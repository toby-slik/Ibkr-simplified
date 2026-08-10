import { describe, it, expect } from "vitest";
import { formatMoney, formatPercent, formatNumber, signClass, formatNewsTime } from "./format.js";

// Intl separates the currency symbol with a non-breaking (U+00A0) or
// narrow-no-break (U+202F) space depending on which ICU build Node was
// compiled against. JS \s matches both, so collapsing whitespace keeps these
// assertions environment-independent — the formatted values contain no other
// whitespace for it to disturb.
const norm = (s) => s.replace(/\s/g, " ");

describe("formatMoney", () => {
  it("formats USD with two decimals", () => {
    expect(norm(formatMoney(1234.5))).toBe("$1,234.50");
  });

  it("respects the currency argument", () => {
    expect(norm(formatMoney(1234.5, "AUD"))).toBe("A$1,234.50");
  });

  it("formats negatives", () => {
    expect(norm(formatMoney(-99.9))).toBe("-$99.90");
  });

  it("renders an em dash for null, undefined and NaN", () => {
    expect(formatMoney(null)).toBe("—");
    expect(formatMoney(undefined)).toBe("—");
    expect(formatMoney(NaN)).toBe("—");
  });

  it("formats zero rather than treating it as missing", () => {
    expect(norm(formatMoney(0))).toBe("$0.00");
  });

  it("adds thousands separators for large values", () => {
    expect(norm(formatMoney(1234567.89))).toBe("$1,234,567.89");
    expect(norm(formatMoney(1234567890.12))).toBe("$1,234,567,890.12");
  });

  it("keeps the sign Intl assigns to negative zero", () => {
    // Unlike Number.prototype.toFixed, Intl currency formatting treats -0 as
    // negative and renders the sign.
    expect(norm(formatMoney(-0))).toBe("-$0.00");
  });

  it("places the symbol per-currency instead of always prefixing $", () => {
    expect(norm(formatMoney(1234.5, "EUR"))).toBe("€1,234.50");
    expect(norm(formatMoney(1234.5, "JPY"))).toBe("¥1,234.5");
  });
});

describe("formatPercent", () => {
  it("scales a fraction to a percentage", () => {
    expect(formatPercent(0.1234)).toBe("12.34%");
  });

  it("honours the digits argument", () => {
    expect(formatPercent(0.1234, 0)).toBe("12%");
  });

  it("keeps the sign on negatives", () => {
    expect(formatPercent(-0.05)).toBe("-5.00%");
  });

  it("renders an em dash for missing values", () => {
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(NaN)).toBe("—");
  });

  it("formats zero rather than treating it as missing", () => {
    expect(formatPercent(0)).toBe("0.00%");
  });

  it("rounds very small non-zero values down to 0.00%", () => {
    expect(formatPercent(0.00001)).toBe("0.00%");
    expect(formatPercent(-0.00001)).toBe("-0.00%");
  });

  it("does not show a sign for negative zero", () => {
    // toFixed (unlike Intl currency formatting above) never renders a sign
    // for -0, so this stays "0.00%" rather than "-0.00%".
    expect(formatPercent(-0)).toBe("0.00%");
  });
});

describe("formatNumber", () => {
  it("fixes to the requested digits", () => {
    expect(formatNumber(3.14159)).toBe("3.14");
    expect(formatNumber(3.14159, 4)).toBe("3.1416");
  });

  it("accepts numeric strings", () => {
    expect(formatNumber("2.5")).toBe("2.50");
  });

  it("renders an em dash for missing values", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(NaN)).toBe("—");
  });

  it("does not show a sign for negative zero", () => {
    expect(formatNumber(-0)).toBe("0.00");
  });
});

describe("signClass", () => {
  it("treats zero and above as positive", () => {
    expect(signClass(0)).toBe("positive");
    expect(signClass(1)).toBe("positive");
  });

  it("treats negative zero as positive, since -0 >= 0", () => {
    expect(signClass(-0)).toBe("positive");
  });

  it("marks negatives", () => {
    expect(signClass(-0.01)).toBe("negative");
  });

  it("returns an empty class for null", () => {
    expect(signClass(null)).toBe("");
  });
});

describe("formatNewsTime", () => {
  it("parses IBKR's GMT date-time string", () => {
    expect(formatNewsTime("20260809-13:45:00")).toBe("Aug 9, 2026, 13:45");
  });

  it("falls back to the raw string when it doesn't match", () => {
    expect(formatNewsTime("not-a-date")).toBe("not-a-date");
  });

  it("returns an empty string for missing values", () => {
    expect(formatNewsTime(null)).toBe("");
    expect(formatNewsTime(undefined)).toBe("");
  });
});
