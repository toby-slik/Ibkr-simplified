import express from "express";
import cors from "cors";
import { api } from "./routes/api.js";
import { chat } from "./routes/chat.js";

// Built here rather than in index.js so tests can import the app and drive it
// without binding a port or starting the tickle loop.
export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use("/api", api);
  app.use("/api/chat", chat);

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(502).json({ error: err.message });
  });

  return app;
}
