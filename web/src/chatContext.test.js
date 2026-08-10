import { describe, it, expect } from "vitest";
import { buildPortfolioSummary } from "./chatContext.js";

describe("buildPortfolioSummary", () => {
  it("returns an empty string when there are no positions", () => {
    expect(buildPortfolioSummary([], null)).toBe("");
    expect(buildPortfolioSummary(null, null)).toBe("");
  });

  it("summarizes holdings, total value and YTD return", () => {
    const positions = [
      {
        symbol: "AAPL",
        position: 10,
        baseMarketValue: 2000,
        baseCurrency: "USD",
        unrealizedPnlPercent: 0.1,
      },
      {
        symbol: "MSFT",
        position: 5,
        baseMarketValue: 1500,
        baseCurrency: "USD",
        unrealizedPnlPercent: -0.05,
      },
    ];
    const performance = { ytdReturnPercent: 0.082 };

    const summary = buildPortfolioSummary(positions, performance);

    expect(summary).toContain("$3,500.00");
    expect(summary).toContain("8.20%");
    expect(summary).toContain("AAPL (10 shares");
    expect(summary).toContain("MSFT (5 shares");
    expect(summary).toContain("-5.0% unrealized P&L");
  });

  it("falls back to 'unknown' YTD when performance is unavailable", () => {
    const positions = [
      { symbol: "AAPL", position: 1, baseMarketValue: 100, baseCurrency: "USD", unrealizedPnlPercent: 0 },
    ];
    expect(buildPortfolioSummary(positions, null)).toContain("YTD return: unknown");
  });
});
