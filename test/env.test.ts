import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/server/env";

describe("parseEnv", () => {
  it("accepts_a_complete_configuration", () => {
    const env = { AIRWALLEX_CLIENT_ID: "id", AIRWALLEX_API_KEY: "key", MCP_PATH_SECRET: "x".repeat(32) };
    expect(parseEnv(env)).toEqual(env);
  });

  it("names_every_missing_setting_in_one_error", () => {
    expect(() => parseEnv({ MCP_PATH_SECRET: "short" })).toThrow(
      /AIRWALLEX_CLIENT_ID.*AIRWALLEX_API_KEY.*MCP_PATH_SECRET must be at least 16/,
    );
  });
});
