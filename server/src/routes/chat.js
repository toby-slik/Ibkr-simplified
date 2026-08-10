import { Router } from "express";

export const chat = Router();

// Overridable so tests can point this at a local mock instead of Google's API
// — see server/test/mock-gemini.mjs. Read at module load (like GATEWAY_BASE in
// ibkr.js), so a test must set GEMINI_API_URL before importing app.js.
const GEMINI_BASE_URL =
  process.env.GEMINI_API_URL || "https://generativelanguage.googleapis.com/v1beta";
const GEMINI_MODEL = "gemini-flash-latest";

chat.get("/status", (req, res) => {
  res.json({ configured: Boolean(process.env.GEMINI_API_KEY) });
});

chat.post("/", async (req, res, next) => {
  // Checked per-request rather than at module load so the "not configured"
  // state can't be baked in before an operator has a chance to set the key.
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res
      .status(503)
      .json({ error: "AI chat is not configured. Set GEMINI_API_KEY on the server." });
  }

  const { messages, portfolioContext } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "messages is required" });
  }

  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content ?? "") }],
  }));

  const systemText =
    "You are a helpful assistant answering questions about the user's IBKR brokerage " +
    "portfolio. Be concise and clear for a beginner investor. You are not a licensed " +
    "financial advisor, so avoid definitive buy/sell recommendations." +
    (portfolioContext ? ` Here is the user's current portfolio: ${portfolioContext}` : "");

  try {
    const response = await fetch(
      `${GEMINI_BASE_URL}/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents,
          systemInstruction: { parts: [{ text: systemText }] },
        }),
      }
    );

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data?.error?.message || `Gemini request failed: ${response.status}`;
      return res.status(502).json({ error: message });
    }

    const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
    res.json({ reply });
  } catch (err) {
    next(err);
  }
});
