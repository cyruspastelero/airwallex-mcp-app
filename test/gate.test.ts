import { describe, expect, it } from "vitest";
import { mcpPathAllowed, secretsMatch } from "../src/server/gate";

const secret = "s3cr3t-path-0123456789";

describe("path secret gate", () => {
  it("allows_only_the_exact_secret_path", () => {
    expect(mcpPathAllowed(`/mcp/${secret}`, secret)).toBe(true);
    expect(mcpPathAllowed(`/mcp/${secret}x`, secret)).toBe(false);
    expect(mcpPathAllowed("/mcp", secret)).toBe(false);
    expect(mcpPathAllowed(`/mcp/${secret}/extra`, secret)).toBe(false);
  });

  it("fails_closed_when_the_secret_is_unset_or_short", () => {
    expect(mcpPathAllowed("/mcp/", "")).toBe(false);
    expect(mcpPathAllowed("/mcp/", undefined)).toBe(false);
    expect(mcpPathAllowed("/mcp/short", "short")).toBe(false);
  });

  it("compares_secrets_of_different_length_as_unequal", () => {
    expect(secretsMatch("abc", "abcd")).toBe(false);
    expect(secretsMatch("abcd", "abcd")).toBe(true);
  });
});
