import { describe, expect, it } from "vitest";

import { parseTonBalance } from "@/lib/ton-balance";

describe("wallet TON balance", () => {
  it("converts nanotons to TON, rounding down to 0.01", () => {
    expect(parseTonBalance({ balance: 2196324774 })).toBe(2.19);
    expect(parseTonBalance({ balance: "25000000000" })).toBe(25);
  });

  it("shows an empty wallet as 0", () => {
    expect(parseTonBalance({ balance: 0 })).toBe(0);
  });

  it("gives no balance for an answer without one", () => {
    expect(parseTonBalance({ error: "not found" })).toBeNull();
    expect(parseTonBalance(null)).toBeNull();
    expect(parseTonBalance({ balance: -5 })).toBeNull();
  });
});
