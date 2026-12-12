import { z } from "zod";

export const TrackTransferInput = z.object({
  reference: z
    .string()
    .max(40)
    .optional()
    .describe("Short reference like P261212-ABC1234. Leave out to track the most recent transfer."),
});

export const TransferIdInput = z.object({ transfer_id: z.uuid() });

export const SimulateStepInput = z.object({
  transfer_id: z.uuid(),
  next_status: z.enum(["PROCESSING", "SENT", "PAID", "FAILED"]),
});
