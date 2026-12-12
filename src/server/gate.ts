/**
 * Access gate for the MCP endpoint.
 *
 * Claude and ChatGPT custom connectors can't send a custom header, so the
 * secret lives in the path: /mcp/<MCP_PATH_SECRET>. Good enough for a sandbox
 * PoC; OAuth replaces it in phase 2.
 */

/** A shorter secret is treated as unset: the gate fails closed. */
const MIN_SECRET_LENGTH = 16;

/** Constant-time comparison for equal-length strings. */
export function secretsMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function mcpPathAllowed(pathname: string, secret: string | undefined): boolean {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return false;
  const prefix = "/mcp/";
  if (!pathname.startsWith(prefix)) return false;
  return secretsMatch(pathname.slice(prefix.length), secret);
}
