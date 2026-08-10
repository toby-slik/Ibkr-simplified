import express from "express";

// A stand-in for Google's Generative Language API.
//
// server/src/routes/chat.js reads its base URL from GEMINI_API_URL at module
// load (chat.js), so a test starts this server, points that env var at it,
// and only THEN imports app.js — same import-order requirement as
// IBKR_GATEWAY_URL in mock-gateway.mjs.

export async function startMockGemini() {
  const app = express();
  app.use(express.json());

  const state = { failStatus: null, failMessage: "mock gemini failure" };
  const calls = { generateContent: 0 };
  let lastRequestBody = null;

  // The real endpoint is "/models/<model>:generateContent" — the colon lives
  // inside a single path segment, not a route separator, so match the whole
  // segment as one param rather than fighting path-to-regexp's own ":" syntax.
  app.post("/v1beta/models/:modelAndAction", (req, res) => {
    calls.generateContent += 1;
    lastRequestBody = req.body;

    if (state.failStatus) {
      return res.status(state.failStatus).json({ error: { message: state.failMessage } });
    }

    const lastUserText = req.body?.contents?.at(-1)?.parts?.[0]?.text || "";
    res.json({
      candidates: [
        { content: { parts: [{ text: `mock reply to: ${lastUserText}` }] } },
      ],
    });
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/v1beta`,
    calls,
    getLastRequestBody: () => lastRequestBody,
    failNext(status, message) {
      state.failStatus = status;
      if (message) state.failMessage = message;
    },
    reset() {
      state.failStatus = null;
      calls.generateContent = 0;
      lastRequestBody = null;
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
