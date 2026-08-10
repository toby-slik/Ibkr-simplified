export function formatMoney(value, currency = "USD") {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatNumber(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return "—";
  return Number(value).toFixed(digits);
}

export function signClass(value) {
  if (value == null) return "";
  return value >= 0 ? "positive" : "negative";
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// IBKR news timestamps are GMT strings like "20260809-13:45:00", not an
// epoch, so this parses the fixed-width format directly rather than handing
// it to Date (which doesn't understand it).
export function formatNewsTime(raw) {
  const match = /^(\d{4})(\d{2})(\d{2})-(\d{2}):(\d{2})/.exec(raw || "");
  if (!match) return raw || "";
  const [, year, month, day, hour, minute] = match;
  return `${MONTHS[Number(month) - 1]} ${Number(day)}, ${year}, ${hour}:${minute}`;
}
