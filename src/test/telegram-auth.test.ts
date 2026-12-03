import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { verifyInitData } from "@/lib/telegram-auth";

const TOKEN = "123456:TEST-TOKEN";
const NOW = 1_800_000_000_000;

// Signs launch data the way Telegram documents it, independently of the code under test.
function sign(fields: Record<string, string>, token = TOKEN): string {
  const check = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const fields = {
  auth_date: String(NOW / 1000 - 60),
  query_id: "AAE",
  user: JSON.stringify({ id: 42, first_name: "Анна", username: "anna_k" }),
};

describe("Telegram launch data", () => {
  it("accepts data signed with the bot's token", async () => {
    expect(await verifyInitData(sign(fields), TOKEN, NOW)).toEqual({ id: 42, firstName: "Анна", username: "anna_k" });
  });

  it("rejects data signed with another token", async () => {
    expect(await verifyInitData(sign(fields, "999:OTHER"), TOKEN, NOW)).toBeNull();
  });

  it("rejects a user changed after signing", async () => {
    const forged = new URLSearchParams(sign(fields));
    forged.set("user", JSON.stringify({ id: 1, first_name: "Анна" }));
    expect(await verifyInitData(forged.toString(), TOKEN, NOW)).toBeNull();
  });

  it("rejects data older than a day", async () => {
    const old = sign({ ...fields, auth_date: String(NOW / 1000 - 25 * 60 * 60) });
    expect(await verifyInitData(old, TOKEN, NOW)).toBeNull();
  });
});
