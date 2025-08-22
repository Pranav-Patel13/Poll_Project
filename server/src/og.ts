import express, { Request, Response } from "express";
import { getPoll } from "./db";
import { getFrontendBase, getPublicBase } from "./config";

// Simple static OG tags renderer
export const ogRouter = express.Router();

ogRouter.get("/og", (req: Request, res: Response) => {
	const q = (req.query.q as string) || "Poll";
	const title = q.length > 120 ? q.slice(0, 117) + "..." : q;
	const site = (req.query.site as string) || "Poll";
	const url = (req.query.url as string) || "";
	const faviconUrl = (req.query.icon as string) || "/favicon.ico";
	const desc = `Vote now: ${title}`;
	const html = `<!doctype html>
		<html lang=\"en\">
		<head>
		<meta charset=\"utf-8\" />
		<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />
		<title>${title} • ${site}</title>
		<link rel=\"icon\" href=\"${faviconUrl}\" />
		<meta property=\"og:type\" content=\"website\" />
		<meta property=\"og:title\" content=\"${title}\" />
		<meta property=\"og:description\" content=\"${desc}\" />
		<meta property=\"og:url\" content=\"${url}\" />
		<meta name=\"twitter:card\" content=\"summary\" />
		<meta name=\"twitter:title\" content=\"${title}\" />
		<meta name=\"twitter:description\" content=\"${desc}\" />
		</head>
		<body>Preview for ${title}</body>
		</html>`;
	res.setHeader("Content-Type", "text/html; charset=utf-8");
	res.send(html);
});

// Share page with OG tags for a specific poll, then redirect to web UI
ogRouter.get("/s/:id", (req: Request, res: Response) => {
	const poll = getPoll(req.params.id);
	if (!poll) return res.status(404).send("Not found");
	const title = poll.question.length > 120 ? poll.question.slice(0, 117) + "..." : poll.question;
	const canonical = `${getFrontendBase(req)}/poll/${poll.id}`;
	const faviconUrl = `/favicon.ico`;
	const desc = `Vote now: ${title}`;
	const html = `<!doctype html>
		<html lang=\"en\">
		<head>
		<meta charset=\"utf-8\" />
		<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />
		<title>${title}</title>
		<link rel=\"icon\" href=\"${faviconUrl}\" />
		<link rel=\"canonical\" href=\"${canonical}\" />
		<meta property=\"og:type\" content=\"website\" />
		<meta property=\"og:title\" content=\"${title}\" />
		<meta property=\"og:description\" content=\"${desc}\" />
		<meta property=\"og:url\" content=\"${canonical}\" />
		<meta name=\"twitter:card\" content=\"summary\" />
		<meta name=\"twitter:title\" content=\"${title}\" />
		<meta name=\"twitter:description\" content=\"${desc}\" />
		<meta http-equiv=\"refresh\" content=\"0; url='${canonical}'\" />
		</head>
		<body>
			<a href=\"${canonical}\">Continue to poll</a>
		</body>
		</html>`;
	res.setHeader("Content-Type", "text/html; charset=utf-8");
	res.send(html);
});


