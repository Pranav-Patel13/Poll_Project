import Database from "better-sqlite3";
import path from "path";
import { randomUUID } from "crypto";

export interface PollRow {
	id: string;
	question: string;
	options_json: string; // JSON string array
	created_at: number; // epoch ms
	expires_at: number; // epoch ms
	secret: string; // creator secret to unlock controls
}

export interface VoteRow {
	id: string;
	poll_id: string;
	option_index: number;
	created_at: number;
	device_hash: string | null;
	token_hash: string | null;
	ip_hash: string | null;
	idempotency_key: string | null;
}

export type Poll = {
	id: string;
	question: string;
	options: string[];
	createdAt: number;
	expiresAt: number;
	secret: string;
};

const dbFile = path.join(process.cwd(), "data.sqlite");
export const db = new Database(dbFile);

db.pragma("journal_mode = WAL");

// Schema
db.exec(`
CREATE TABLE IF NOT EXISTS polls (
	id TEXT PRIMARY KEY,
	question TEXT NOT NULL,
	options_json TEXT NOT NULL,
	created_at INTEGER NOT NULL,
	expires_at INTEGER NOT NULL,
	secret TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS votes (
	id TEXT PRIMARY KEY,
	poll_id TEXT NOT NULL,
	option_index INTEGER NOT NULL,
	created_at INTEGER NOT NULL,
	device_hash TEXT,
	token_hash TEXT,
	ip_hash TEXT,
	idempotency_key TEXT,
	FOREIGN KEY(poll_id) REFERENCES polls(id)
);

CREATE INDEX IF NOT EXISTS idx_votes_poll ON votes(poll_id);
CREATE INDEX IF NOT EXISTS idx_votes_poll_option ON votes(poll_id, option_index);
CREATE INDEX IF NOT EXISTS idx_votes_idem ON votes(poll_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_votes_token ON votes(poll_id, token_hash);
CREATE INDEX IF NOT EXISTS idx_votes_device ON votes(poll_id, device_hash);
`);

export function insertPoll(question: string, options: string[], ttlMs: number) {
	const id = randomUUID();
	const secret = randomUUID();
	const createdAt = Date.now();
	const expiresAt = createdAt + ttlMs;
	const stmt = db.prepare(
		`INSERT INTO polls (id, question, options_json, created_at, expires_at, secret)
		 VALUES (@id, @question, @options_json, @created_at, @expires_at, @secret)`
	);
	stmt.run({
		id,
		question,
		options_json: JSON.stringify(options),
		created_at: createdAt,
		expires_at: expiresAt,
		secret,
	});
	return { id, secret, createdAt, expiresAt };
}

export function getPoll(pollId: string): Poll | null {
	const row = db.prepare("SELECT * FROM polls WHERE id = ?").get(pollId) as PollRow | undefined;
	if (!row) return null;
	return {
		id: row.id,
		question: row.question,
		options: JSON.parse(row.options_json),
		createdAt: row.created_at,
		expiresAt: row.expires_at,
		secret: row.secret,
	};
}

export function isExpired(poll: Poll) {
	return Date.now() >= poll.expiresAt;
}

export function insertVote(params: {
	pollId: string;
	optionIndex: number;
	deviceHash?: string | null;
	tokenHash?: string | null;
	ipHash?: string | null;
	idempotencyKey?: string | null;
}) {
	const id = randomUUID();
	const createdAt = Date.now();
	const stmt = db.prepare(`
		INSERT INTO votes (id, poll_id, option_index, created_at, device_hash, token_hash, ip_hash, idempotency_key)
		VALUES (@id, @poll_id, @option_index, @created_at, @device_hash, @token_hash, @ip_hash, @idempotency_key)
	`);
	stmt.run({
		id,
		poll_id: params.pollId,
		option_index: params.optionIndex,
		created_at: createdAt,
		device_hash: params.deviceHash ?? null,
		token_hash: params.tokenHash ?? null,
		ip_hash: params.ipHash ?? null,
		idempotency_key: params.idempotencyKey ?? null,
	});
	return { id, createdAt };
}

export function hasExistingVote(params: {
	pollId: string;
	deviceHash?: string | null;
	tokenHash?: string | null;
	ipHash?: string | null;
}): { exists: boolean; optionIndex?: number } {
	const row = db
		.prepare(
			`SELECT option_index FROM votes WHERE poll_id = @pollId AND (
				(token_hash IS NOT NULL AND token_hash = @tokenHash) OR
				(device_hash IS NOT NULL AND device_hash = @deviceHash) OR
				(ip_hash IS NOT NULL AND ip_hash = @ipHash)
			) ORDER BY created_at ASC LIMIT 1`
		)
		.get({
			pollId: params.pollId,
			tokenHash: params.tokenHash ?? null,
			deviceHash: params.deviceHash ?? null,
			ipHash: params.ipHash ?? null,
		}) as { option_index: number } | undefined;
	if (!row) return { exists: false };
	return { exists: true, optionIndex: row.option_index };
}

export function getResults(pollId: string, optionsLength: number) {
	const counts: number[] = Array(optionsLength).fill(0);
	const rows = db
		.prepare("SELECT option_index, COUNT(*) as c FROM votes WHERE poll_id = ? GROUP BY option_index")
		.all(pollId) as { option_index: number; c: number }[];
	for (const r of rows) counts[r.option_index] = Number(r.c);
	const total = counts.reduce((a, b) => a + b, 0);
	const pct = counts.map((c) => (total === 0 ? 0 : Math.round((c * 10000) / total) / 100));
	return { counts, total, pct };
}

export function getIdempotentVote(pollId: string, idempotencyKey: string) {
	const row = db
		.prepare("SELECT id, option_index FROM votes WHERE poll_id = ? AND idempotency_key = ?")
		.get(pollId, idempotencyKey) as { id: string; option_index: number } | undefined;
	return row || null;
}

export function computeInsight(pollId: string, options: string[]) {
	const { counts, total, pct } = getResults(pollId, options.length);
	if (total < 20) return null;
	let topIndex = 0;
	for (let i = 1; i < counts.length; i++) if (counts[i] > counts[topIndex]) topIndex = i;
	const sorted = [...counts].sort((a, b) => b - a);
	const margin = sorted.length > 1 ? sorted[0] - sorted[1] : sorted[0];
	const isTie = sorted.length > 1 && sorted[0] === sorted[1];
	if (isTie) {
		return `Tie at ${sorted[0]} votes; no clear leader yet.`;
	}
	const topPct = pct[topIndex];
	let cohort = "recent voters";
	// Simple heuristic: if most votes in last 2 hours, say "last 2h"
	const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
	const recent = db
		.prepare("SELECT COUNT(*) as c FROM votes WHERE poll_id = ? AND created_at >= ?")
		.get(pollId, twoHoursAgo) as { c: number };
	if (recent && recent.c > total / 2) cohort = "last 2h";
	if (margin >= Math.max(2, Math.ceil(total * 0.1))) {
		return `${options[topIndex]} leads with ${topPct}% ; strongest among ${cohort}.`;
	}
	return `${options[topIndex]} slightly ahead at ${topPct}% among ${cohort}.`;
}


