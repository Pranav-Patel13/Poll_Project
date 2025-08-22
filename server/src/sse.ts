import { Response } from "express";

type Client = { id: string; res: Response };

const pollIdToClients: Map<string, Client[]> = new Map();

export function addSseClient(pollId: string, clientId: string, res: Response) {
	res.setHeader("Content-Type", "text/event-stream");
	res.setHeader("Cache-Control", "no-cache");
	res.setHeader("Connection", "keep-alive");
	res.flushHeaders?.();

	const list = pollIdToClients.get(pollId) ?? [];
	list.push({ id: clientId, res });
	pollIdToClients.set(pollId, list);

	res.on("close", () => {
		removeSseClient(pollId, clientId);
	});
}

export function removeSseClient(pollId: string, clientId: string) {
	const list = pollIdToClients.get(pollId);
	if (!list) return;
	const next = list.filter((c) => c.id !== clientId);
	if (next.length === 0) pollIdToClients.delete(pollId);
	else pollIdToClients.set(pollId, next);
}

export function broadcast(pollId: string, event: string, data: unknown) {
	const list = pollIdToClients.get(pollId);
	if (!list) return;
	const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
	for (const client of list) {
		try {
			client.res.write(payload);
		} catch {
			// drop
		}
	}
}


