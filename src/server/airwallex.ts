/**
 * Minimal Airwallex API client, sandbox only.
 *
 * The host is a constant on purpose: there is no setting that can point this
 * server at production.
 */
export const SANDBOX_BASE_URL = "https://api.sandbox.airwallex.com";

/** Log in again this long before the token's stated expiry. */
const REFRESH_MARGIN_MS = 60_000;

/** Give up on any single Airwallex call after this long. */
const REQUEST_TIMEOUT_MS = 20_000;

export interface AirwallexCredentials {
  clientId: string;
  apiKey: string;
}

interface Session {
  token: string;
  expiresAt: number;
}

/**
 * Exchange the client id and API key for a bearer token.
 *
 * Airwallex answers 201 here. The failure message deliberately leaves the
 * response body out: an auth error can echo parts of what was sent.
 */
async function login(credentials: AirwallexCredentials): Promise<Session> {
  const res = await fetch(`${SANDBOX_BASE_URL}/api/v1/authentication/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-client-id": credentials.clientId,
      "x-api-key": credentials.apiKey,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Airwallex sandbox login failed (${res.status})`);

  const body = (await res.json()) as { token?: string; expires_at?: string };
  if (!body.token) throw new Error("Airwallex sandbox login returned no token");

  const parsed = body.expires_at ? Date.parse(body.expires_at) : Number.NaN;
  const expiresAt = Number.isNaN(parsed) ? Date.now() + 30 * 60_000 : parsed;
  return { token: body.token, expiresAt };
}

/** Pull Airwallex's own error message out of a failed response, if it has one. */
/** Names the fields a validation error points at, e.g. " Fields: beneficiary.address.city (required)". */
function fieldErrors(details: unknown): string {
  const errors = (details as { errors?: unknown } | null)?.errors;
  if (!Array.isArray(errors)) return "";
  const named = errors
    .map((e: { source?: unknown; code?: unknown }) =>
      typeof e?.source === "string" ? `${e.source}${typeof e.code === "string" ? ` (${e.code})` : ""}` : "",
    )
    .filter(Boolean)
    .slice(0, 5);
  return named.length ? ` Fields: ${named.join(", ")}` : "";
}

async function errorDetail(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: unknown; code?: unknown; details?: unknown };
    if (typeof body.message === "string") return `: ${body.message}${fieldErrors(body.details)}`;
    if (typeof body.code === "string") return `: ${body.code}`;
  } catch {
    // Not JSON. The status code alone still says what failed.
  }
  return "";
}

export class AirwallexClient {
  #session: Session | null = null;
  /** A login in progress, shared so concurrent requests don't each log in. */
  #pending: Promise<Session> | null = null;

  constructor(private readonly credentials: AirwallexCredentials) {}

  async #token(): Promise<string> {
    if (this.#session && this.#session.expiresAt - REFRESH_MARGIN_MS > Date.now()) {
      return this.#session.token;
    }
    this.#pending ??= login(this.credentials).finally(() => {
      this.#pending = null;
    });
    this.#session = await this.#pending;
    return this.#session.token;
  }

  async #send<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${SANDBOX_BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${await this.#token()}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Airwallex ${method} ${path} failed (${res.status})${await errorDetail(res)}`);
    }
    return (await res.json()) as T;
  }

  get<T>(path: string): Promise<T> {
    return this.#send<T>("GET", path);
  }

  post<T>(path: string, body: unknown): Promise<T> {
    return this.#send<T>("POST", path, body);
  }
}
