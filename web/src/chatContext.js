import { formatMoney, formatPercent } from "./format.js";

// Turns the same data the dashboard already fetches into a short text blob
// the server forwards to Gemini as context, so the assistant can answer
// questions like "how is my portfolio doing" without the model having any
// direct access to the user's IBKR account.
export function buildPortfolioSummary(positions, performance) {
  if (!Array.isArray(positions) || positions.length === 0) return "";

  const baseCurrency = positions[0]?.baseCurrency || performance?.baseCurrency || "USD";
  const totalValue = positions.reduce((sum, p) => sum + p.baseMarketValue, 0);
  const holdings = positions
    .map(
      (p) =>
        `${p.symbol} (${p.position} shares, ${formatMoney(p.baseMarketValue, baseCurrency)}, ` +
        `${formatPercent(p.unrealizedPnlPercent, 1)} unrealized P&L)`
    )
    .join("; ");

  const ytd =
    performance?.ytdReturnPercent != null
      ? formatPercent(performance.ytdReturnPercent, 2)
      : "unknown";

  return (
    `Total value: ${formatMoney(totalValue, baseCurrency)}. YTD return: ${ytd}. ` +
    `Holdings: ${holdings}.`
  );
}
