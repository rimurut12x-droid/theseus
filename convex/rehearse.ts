import { v } from "convex/values";
import { internalAction } from "./_generated/server";

// Replaced by the real pipeline in Task 6.
export const validateAndBaseline = internalAction({
  args: { runId: v.id("runs") },
  handler: async () => {
    throw new Error("Rehearsal pipeline not implemented yet");
  },
});
