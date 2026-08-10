import { useEffect, useRef, useState } from "react";
import { getChatStatus, sendChatMessage, getPositions, getPerformance } from "../api.js";
import { buildPortfolioSummary } from "../chatContext.js";

export default function Chat() {
  const [status, setStatus] = useState("checking"); // checking | ready | unconfigured | error
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const portfolioContext = useRef("");
  const bottomRef = useRef(null);

  useEffect(() => {
    getChatStatus()
      .then((s) => setStatus(s?.configured ? "ready" : "unconfigured"))
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    // Best-effort: if this fails, the chat still works, just without
    // portfolio-aware answers.
    Promise.all([getPositions(), getPerformance()])
      .then(([positions, performance]) => {
        portfolioContext.current = buildPortfolioSummary(positions, performance);
      })
      .catch(() => {});
  }, [status]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setError(null);
    setSending(true);
    try {
      const { reply } = await sendChatMessage(nextMessages, portfolioContext.current);
      setMessages([...nextMessages, { role: "assistant", content: reply }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  if (status === "checking") return <div className="loading">Loading…</div>;

  if (status === "unconfigured") {
    return (
      <div className="card">
        <h2>AI Chat</h2>
        <p className="stat-label">
          AI chat is not configured yet. Ask the site owner to set the{" "}
          <code>GEMINI_API_KEY</code> environment variable on the server.
        </p>
      </div>
    );
  }

  if (status === "error") {
    return <div className="error-msg">Could not reach the chat service. Try again later.</div>;
  }

  return (
    <div className="card chat-card">
      <h2>AI Chat</h2>
      <p className="stat-label">
        Ask about your portfolio. This is general information, not financial advice.
      </p>

      <div className="chat-window">
        {messages.length === 0 && (
          <div className="stat-label">Try asking "How is my portfolio doing this year?"</div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`chat-bubble ${m.role}`}>
            {m.content}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {error && <div className="error-msg">{error}</div>}

      <form className="chat-input-row" onSubmit={handleSend}>
        <input
          className="chat-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about your portfolio…"
          disabled={sending}
        />
        <button className="tab-btn" type="submit" disabled={sending || !input.trim()}>
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
    </div>
  );
}
