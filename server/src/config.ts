import type { Request } from "express";
import os from "os";

function getLocalIPv4(): string | null {
	const nets = os.networkInterfaces();
	for (const name of Object.keys(nets)) {
		const list = nets[name];
		if (!list) continue;
		for (const net of list) {
			if (net.family === "IPv4" && !net.internal) {
				return net.address;
			}
		}
	}
	return null;
}

function splitHostPort(hostHeader: string | undefined): { host: string; port?: number } {
	const raw = hostHeader || "";
	const idx = raw.lastIndexOf(":");
	if (idx > -1 && !raw.endsWith("]")) {
		const host = raw.slice(0, idx);
		const portNum = Number(raw.slice(idx + 1));
		return { host, port: Number.isFinite(portNum) ? portNum : undefined };
	}
	return { host: raw, port: undefined };
}

export function getPublicBase(req: Request) {
	// Backend base used in share links and QR
	if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL;
	const { host } = splitHostPort(req.get("host"));
	if (host.includes("localhost")) {
		const ip = getLocalIPv4();
		if (ip) return `${req.protocol}://${ip}:4000`;
	}
	return `${req.protocol}://${req.get("host")}`;
}

export function getFrontendBase(req: Request) {
	// Frontend base where the web UI is served
	if (process.env.FRONTEND_BASE_URL) return process.env.FRONTEND_BASE_URL;
	const { host } = splitHostPort(req.get("host"));
	if (host.includes("localhost")) {
		return `${req.protocol}://localhost:5173`;
	}
	// If on LAN/IP, point to same host but Vite port 5173
	return `${req.protocol}://${host}:5173`;
}


