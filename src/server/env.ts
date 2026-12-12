/** Worker configuration, checked on the first request. All three are secrets. */
import { z } from "zod";

const EnvSchema = z.object({
  AIRWALLEX_CLIENT_ID: z
    .string({ error: "AIRWALLEX_CLIENT_ID is not set" })
    .min(1, "AIRWALLEX_CLIENT_ID is not set"),
  AIRWALLEX_API_KEY: z
    .string({ error: "AIRWALLEX_API_KEY is not set" })
    .min(1, "AIRWALLEX_API_KEY is not set"),
  MCP_PATH_SECRET: z
    .string({ error: "MCP_PATH_SECRET is not set" })
    .min(16, "MCP_PATH_SECRET must be at least 16 characters"),
});

export type Env = z.infer<typeof EnvSchema>;

/** Throws one message listing every missing or invalid setting. */
export function parseEnv(raw: unknown): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  throw new Error(`Invalid configuration: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
}
