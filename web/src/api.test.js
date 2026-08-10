import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getAuthStatus,
  getPositions,
  getAllocation,
  getPerformance,
  getQuote,
  getQuotes,
  getHistory,
  getTrades,
  getChatStatus,
  sendChatMessage,
} from "./api.js";

function jsonResponse(ok, body) {
  return {
    ok,
    json: () => Promise.resolve(body),
  };
}

beforeEach(() => {
  global.fetch = vi.fn();
});

describe("getAuthStatus", () => {
  it("requests the auth-status endpoint", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { authenticated: true }));
    const result = await getAuthStatus();
    expect(global.fetch).toHaveBeenCalledWith("/api/auth-status");
    expect(result).toEqual({ authenticated: true });
  });

  it("throws the server error message on a non-ok response", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, { error: "not logged in" }));
    await expect(getAuthStatus()).rejects.toThrow("not logged in");
    expect(global.fetch).toHaveBeenCalledWith("/api/auth-status");
  });
});

describe("getPositions", () => {
  it("requests the positions endpoint", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, [{ conid: 1 }]));
    const result = await getPositions();
    expect(global.fetch).toHaveBeenCalledWith("/api/positions");
    expect(result).toEqual([{ conid: 1 }]);
  });

  it("falls back to a generic message when the error body has no error field", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, {}));
    await expect(getPositions()).rejects.toThrow("Request failed: /positions");
    expect(global.fetch).toHaveBeenCalledWith("/api/positions");
  });
});

describe("getAllocation", () => {
  it("requests the allocation endpoint", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { stocks: 0.5 }));
    const result = await getAllocation();
    expect(global.fetch).toHaveBeenCalledWith("/api/allocation");
    expect(result).toEqual({ stocks: 0.5 });
  });

  it("throws on a non-ok response", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, { error: "boom" }));
    await expect(getAllocation()).rejects.toThrow("boom");
    expect(global.fetch).toHaveBeenCalledWith("/api/allocation");
  });
});

describe("getPerformance", () => {
  it("requests the performance endpoint", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { ytd: 0.1 }));
    const result = await getPerformance();
    expect(global.fetch).toHaveBeenCalledWith("/api/performance");
    expect(result).toEqual({ ytd: 0.1 });
  });

  it("throws on a non-ok response", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, { error: "boom" }));
    await expect(getPerformance()).rejects.toThrow("boom");
    expect(global.fetch).toHaveBeenCalledWith("/api/performance");
  });
});

describe("getQuote", () => {
  it("requests the quote endpoint for a single conid", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { conid: 265598, last: 150 }));
    const result = await getQuote(265598);
    expect(global.fetch).toHaveBeenCalledWith("/api/quote/265598");
    expect(result).toEqual({ conid: 265598, last: 150 });
  });

  it("throws on a non-ok response", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, { error: "unknown conid" }));
    await expect(getQuote(265598)).rejects.toThrow("unknown conid");
    expect(global.fetch).toHaveBeenCalledWith("/api/quote/265598");
  });
});

describe("getQuotes", () => {
  it("joins conids into a comma-separated query string", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, [{ conid: 1 }, { conid: 2 }]));
    const result = await getQuotes([265598, 8314]);
    expect(global.fetch).toHaveBeenCalledWith("/api/quotes?conids=265598,8314");
    expect(result).toEqual([{ conid: 1 }, { conid: 2 }]);
  });

  it("throws on a non-ok response", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, { error: "boom" }));
    await expect(getQuotes([265598, 8314])).rejects.toThrow("boom");
    expect(global.fetch).toHaveBeenCalledWith("/api/quotes?conids=265598,8314");
  });
});

describe("getHistory", () => {
  it("requests history for a conid with the period query string", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { points: [] }));
    const result = await getHistory(265598, "1y");
    expect(global.fetch).toHaveBeenCalledWith("/api/history/265598?period=1y");
    expect(result).toEqual({ points: [] });
  });

  it("throws on a non-ok response", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, { error: "boom" }));
    await expect(getHistory(265598, "1y")).rejects.toThrow("boom");
    expect(global.fetch).toHaveBeenCalledWith("/api/history/265598?period=1y");
  });
});

describe("getChatStatus", () => {
  it("requests the chat status endpoint", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { configured: true }));
    const result = await getChatStatus();
    expect(global.fetch).toHaveBeenCalledWith("/api/chat/status");
    expect(result).toEqual({ configured: true });
  });
});

describe("sendChatMessage", () => {
  it("posts messages and portfolio context as JSON", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, { reply: "hi there" }));
    const messages = [{ role: "user", content: "How am I doing?" }];
    const result = await sendChatMessage(messages, "AAPL: 10 shares");

    expect(global.fetch).toHaveBeenCalledWith("/api/chat/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, portfolioContext: "AAPL: 10 shares" }),
    });
    expect(result).toEqual({ reply: "hi there" });
  });

  it("throws the server error message on a non-ok response", async () => {
    global.fetch.mockResolvedValue(
      jsonResponse(false, { error: "AI chat is not configured." })
    );
    await expect(sendChatMessage([{ role: "user", content: "hi" }])).rejects.toThrow(
      "AI chat is not configured."
    );
  });
});

describe("getTrades", () => {
  it("requests trades for a conid", async () => {
    global.fetch.mockResolvedValue(jsonResponse(true, [{ id: "t1" }]));
    const result = await getTrades(265598);
    expect(global.fetch).toHaveBeenCalledWith("/api/trades/265598");
    expect(result).toEqual([{ id: "t1" }]);
  });

  it("throws on a non-ok response", async () => {
    global.fetch.mockResolvedValue(jsonResponse(false, { error: "boom" }));
    await expect(getTrades(265598)).rejects.toThrow("boom");
    expect(global.fetch).toHaveBeenCalledWith("/api/trades/265598");
  });
});
