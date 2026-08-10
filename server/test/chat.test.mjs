import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startMockGemini } from "./mock-gemini.mjs";

// chat.js resolves GEMINI_API_URL at module load, so the mock must be running
// and the env var set BEFORE app.js (and therefore chat.js) is imported —
// same dance as api.test.mjs does for IBKR_GATEWAY_URL.
let gemini;
let server;
let baseUrl;

before(async () => {
  gemini = await startMockGemini();
  process.env.GEMINI_API_URL = gemini.baseUrl;
  process.env.GEMINI_API_KEY = "test-key";

  const { createApp } = await import("../src/app.js");
  server = await new Promise((resolve) => {
    const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await gemini.close();
});

beforeEach(() => {
  gemini.reset();
  process.env.GEMINI_API_KEY = "test-key";
});

async function get(path) {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: await res.json() };
}

async function post(path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

test("GET /api/chat/status reports configured when GEMINI_API_KEY is set", async () => {
  const { status, body } = await get("/api/chat/status");
  assert.equal(status, 200);
  assert.equal(body.configured, true);
});

test("GET /api/chat/status reports not configured when GEMINI_API_KEY is unset", async () => {
  delete process.env.GEMINI_API_KEY;
  const { body } = await get("/api/chat/status");
  assert.equal(body.configured, false);
});

test("POST /api/chat/ returns 503 with a clear message when GEMINI_API_KEY is unset", async () => {
  delete process.env.GEMINI_API_KEY;
  const { status, body } = await post("/api/chat/", {
    messages: [{ role: "user", content: "How is my portfolio doing?" }],
  });
  assert.equal(status, 503);
  assert.match(body.error, /not configured/i);
  assert.equal(gemini.calls.generateContent, 0, "should never call Gemini without a key");
});

test("POST /api/chat/ requires a non-empty messages array", async () => {
  const { status, body } = await post("/api/chat/", { messages: [] });
  assert.equal(status, 400);
  assert.ok(body.error);
});

test("POST /api/chat/ forwards the conversation to Gemini and returns the reply", async () => {
  const { status, body } = await post("/api/chat/", {
    messages: [
      { role: "user", content: "What is diversification?" },
      { role: "assistant", content: "Spreading investments to reduce risk." },
      { role: "user", content: "How diversified am I?" },
    ],
  });
  assert.equal(status, 200);
  assert.equal(body.reply, "mock reply to: How diversified am I?");
  assert.equal(gemini.calls.generateContent, 1);

  // assistant messages map to Gemini's "model" role.
  const sent = gemini.getLastRequestBody();
  assert.equal(sent.contents[1].role, "model");
  assert.equal(sent.contents[0].role, "user");
});

test("POST /api/chat/ includes portfolioContext in the system instruction", async () => {
  await post("/api/chat/", {
    messages: [{ role: "user", content: "Am I diversified?" }],
    portfolioContext: "AAPL: 10 shares worth $2,000.",
  });
  const sent = gemini.getLastRequestBody();
  assert.match(sent.systemInstruction.parts[0].text, /AAPL: 10 shares worth \$2,000\./);
});

test("POST /api/chat/ surfaces a Gemini error as 502", async () => {
  gemini.failNext(429, "quota exceeded");
  const { status, body } = await post("/api/chat/", {
    messages: [{ role: "user", content: "hi" }],
  });
  assert.equal(status, 502);
  assert.match(body.error, /quota exceeded/);
});
