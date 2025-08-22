import express from "express";
import morgan from "morgan";
import path from "path";
import { api } from "./routes";
import { ogRouter } from "./og";
import { getFrontendBase } from "./config";

const app = express();
app.use(morgan("dev"));

app.use("/api", api);
app.use("/", ogRouter);

// health
app.get("/health", (_req, res) => res.json({ ok: true }));

// static favicon for previews
app.get("/favicon.ico", (_req, res) => {
	res.sendFile(path.join(__dirname, "favicon.ico"), (err) => {
		if (err) res.status(204).end();
	});
});

// Redirect backend /poll/:id to frontend UI, so direct opens work
app.get("/poll/:id", (req, res) => {
	const target = `${getFrontendBase(req)}/poll/${req.params.id}`;
	res.redirect(302, target);
});

const port = process.env.PORT ? Number(process.env.PORT) : 4000;
app.listen(port, () => {
	console.log(`Server listening on http://localhost:${port}`);
});

// Basic JSON error handler
process.on('uncaughtException', (err) => {
	console.error('uncaughtException', err);
});
process.on('unhandledRejection', (err) => {
	console.error('unhandledRejection', err);
});


