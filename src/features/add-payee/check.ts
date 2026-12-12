/** Say what an account check found, in plain words. Pure. */
import type { VerifyDto } from "./types";

const NAME_MATCH: Record<string, string> = {
  FULL_MATCH: "The name matches.",
  PARTIAL_MATCH: "The name is close to the one on record",
  NOT_MATCHED: "The name does not match the one on record",
};

/** Plain words for what the account check found. */
export function describeCheck(c: VerifyDto): { text: string; tone: "ok" | "bad" | "wait" } {
  const holder = c.resolved_account_name ? ` (${c.resolved_account_name})` : "";
  if (c.code === "VERIFIED") {
    const match = NAME_MATCH[c.name_match];
    const named = match ? ` ${match.endsWith(".") ? match : `${match}${holder}.`}` : "";
    return { text: `Verified: this account exists.${named}`, tone: "ok" };
  }
  if (c.code === "INVALID")
    return { text: "Invalid: this account does not exist or is closed.", tone: "bad" };
  if (c.code === "CANNOT_VERIFY") {
    return {
      text: "Can't verify: this account can't be checked automatically. You can still validate and save it.",
      tone: "wait",
    };
  }
  return { text: "The checking service is busy. Try again in a moment.", tone: "wait" };
}
