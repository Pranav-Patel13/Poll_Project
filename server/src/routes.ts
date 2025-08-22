import express, { Request, Response } from "express";
import QRCode from "qrcode";
import cookieParser from "cookie-parser";
import cors from "cors";
import crypto from "crypto";
import { z } from "zod";
import { addSseClient, broadcast } from "./sse";
import { getPublicBase } from "./config";
import {
	computeInsight,
	getIdempotentVote,
	getPoll,
	getResults,
	hasExistingVote,
	isExpired,
	insertPoll,
	insertVote,
} from "./db";

export const api = express.Router();

api.use(cors({ origin: true, credentials: true }));
api.use(express.json());
api.use(cookieParser());

const CreateSchema = z.object({
	question: z.string().min(3).max(120),
	options: z.array(z.string().min(1)).min(2).max(4),
	expiryHours: z.number().int().min(1).max(72).optional().default(24),
});

api.post("/polls", (req: Request, res: Response) => {
	let { question, options, expiryHours } = CreateSchema.parse(req.body);
	// quick-create: split by delimiters if a single string of options was sent
	if (options.length === 1) {
		const raw = options[0];
		const parts = raw
			.split(/[\|,;\n]+/)
			.map((s) => s.trim())
			.filter(Boolean);
		if (parts.length >= 2 && parts.length <= 4) options = parts;
	}
	const ttlMs = expiryHours * 60 * 60 * 1000;
	const { id, secret, createdAt, expiresAt } = insertPoll(question, options, ttlMs);
	const shareUrl = `${getPublicBase(req)}/s/${id}`;
	res.json({ id, secret, createdAt, expiresAt, shareUrl });
});

api.get("/polls/:id", (req: Request, res: Response) => {
	const poll = getPoll(req.params.id);
	if (!poll) return res.status(404).json({ error: "Not found" });
	const expired = isExpired(poll);
	const results = getResults(poll.id, poll.options.length);
	res.json({ ...poll, expired, results });
});

api.get("/polls/:id/qr", async (req: Request, res: Response) => {
	const poll = getPoll(req.params.id);
	if (!poll) return res.status(404).send("Not found");
	const shareUrl = `${getPublicBase(req)}/s/${poll.id}`;
	const png = await QRCode.toBuffer(shareUrl, { type: "png", width: 256 });
	res.setHeader("Content-Type", "image/png");
	res.send(png);
});

function sha256Hex(input: string) {
	return crypto.createHash("sha256").update(input).digest("hex");
}

api.post("/polls/:id/votes", (req: Request, res: Response) => {
	const poll = getPoll(req.params.id);
	if (!poll) return res.status(404).json({ error: "Not found" });
	if (isExpired(poll)) return res.status(410).json({ error: "Poll expired" });

	const VoteSchema = z.object({ optionIndex: z.number().int().min(0).max(poll.options.length - 1) });
	const { optionIndex } = VoteSchema.parse(req.body);

	// idempotency
	const idem = (req.header("Idempotency-Key") as string) || "";
	if (idem) {
		const existing = getIdempotentVote(poll.id, idem);
		if (existing) return res.status(200).json({ id: existing.id, optionIndex: existing.option_index, idempotent: true });
	}

	// token cookie
	const existingToken = (req.cookies?.vote_token as string) || "";
	const token = existingToken || crypto.randomBytes(16).toString("hex");
	const tokenHash = sha256Hex(`${poll.id}:${token}`);
	if (!existingToken) {
		res.cookie("vote_token", token, { httpOnly: true, sameSite: "lax", maxAge: 365 * 24 * 60 * 60 * 1000 });
	}

	// soft fingerprint
	const ua = req.get("user-agent") || "";
	const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "";
	const deviceHash = sha256Hex(`${ua}`);
	const ipHash = sha256Hex(`${ip}`);

	// duplicate?
	const dup = hasExistingVote({ pollId: poll.id, tokenHash, deviceHash, ipHash });
	if (dup.exists) {
		return res.status(200).json({ error: "already_voted", optionIndex: dup.optionIndex });
	}

	const { id } = insertVote({ pollId: poll.id, optionIndex, tokenHash, deviceHash, ipHash, idempotencyKey: idem || null });
	const results = getResults(poll.id, poll.options.length);
	broadcast(poll.id, "results", results);
	res.json({ id, optionIndex });
});

api.get("/polls/:id/sse", (req: Request, res: Response) => {
	const poll = getPoll(req.params.id);
	if (!poll) return res.status(404).end();
	const clientId = crypto.randomUUID();
	addSseClient(poll.id, clientId, res);
	// send initial snapshot
	const results = getResults(poll.id, poll.options.length);
	res.write(`event: results\ndata: ${JSON.stringify(results)}\n\n`);
});

api.get("/polls/:id/insight", (req: Request, res: Response) => {
	const poll = getPoll(req.params.id);
	if (!poll) return res.status(404).json({ error: "Not found" });
	const summary = computeInsight(poll.id, poll.options);
	if (!summary) return res.status(204).end();
	res.json({ summary });
});


