import { afterEach, describe, expect, it, vi } from "vitest";
import { AirwallexClient, SANDBOX_BASE_URL } from "../src/server/airwallex";

const credentials = { clientId: "client", apiKey: "key" };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function loginResponse(minutesValid = 30): Response {
  const expiresAt = new Date(Date.now() + minutesValid * 60_000).toISOString();
  return jsonResponse(201, { token: "tok", expires_at: expiresAt });
}

afterEach(() => vi.unstubAllGlobals());

describe("AirwallexClient", () => {
  it("only_ever_calls_the_sandbox_host", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(loginResponse())
      .mockResolvedValueOnce(jsonResponse(200, []));
    vi.stubGlobal("fetch", fetchMock);

    await new AirwallexClient(credentials).get("/api/v1/balances/current");

    for (const [url] of fetchMock.mock.calls) {
      expect(String(url).startsWith(SANDBOX_BASE_URL)).toBe(true);
    }
    expect(SANDBOX_BASE_URL).toBe("https://api.sandbox.airwallex.com");
  });

  it("treats_201_login_as_success_and_reuses_the_token", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(loginResponse())
      .mockImplementation(async () => jsonResponse(200, []));
    vi.stubGlobal("fetch", fetchMock);

    const client = new AirwallexClient(credentials);
    await client.get("/a");
    await client.get("/b");

    const loginCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith("/api/v1/authentication/login"),
    );
    expect(loginCalls).toHaveLength(1);
    expect(fetchMock.mock.calls[1]?.[1]?.headers?.Authorization).toBe("Bearer tok");
  });

  it("logs_in_again_when_the_token_is_about_to_expire", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(loginResponse(0.5))
      .mockResolvedValueOnce(jsonResponse(200, []))
      .mockResolvedValueOnce(loginResponse())
      .mockResolvedValueOnce(jsonResponse(200, []));
    vi.stubGlobal("fetch", fetchMock);

    const client = new AirwallexClient(credentials);
    await client.get("/a");
    await client.get("/b");

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("names_the_failed_call_and_surfaces_the_airwallex_message", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(loginResponse())
        .mockResolvedValueOnce(jsonResponse(400, { code: "invalid_argument", message: "amount too small" })),
    );

    await expect(new AirwallexClient(credentials).post("/api/v1/fx/conversions/create", {})).rejects.toThrow(
      "POST /api/v1/fx/conversions/create failed (400): amount too small",
    );
  });

  it("names_the_fields_airwallex_rejected", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(loginResponse())
        .mockResolvedValueOnce(
          jsonResponse(400, {
            code: "validation_failed",
            message: "The request failed our schema validation.",
            details: {
              errors: [
                { source: "beneficiary.address.street_address", code: "invalid_length" },
                { source: "beneficiary.bank_details.sort_code", code: "invalid_format" },
              ],
            },
          }),
        ),
    );

    await expect(new AirwallexClient(credentials).post("/api/v1/beneficiaries/validate", {})).rejects.toThrow(
      "The request failed our schema validation. Fields: beneficiary.address.street_address (invalid_length), beneficiary.bank_details.sort_code (invalid_format)",
    );
  });

  it("does_not_echo_the_body_when_login_fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(jsonResponse(401, { message: "secret-ish detail" })),
    );

    const failure = new AirwallexClient(credentials).get("/a");
    await expect(failure).rejects.toThrow("Airwallex sandbox login failed (401)");
    await expect(failure).rejects.not.toThrow("secret-ish");
  });
});
