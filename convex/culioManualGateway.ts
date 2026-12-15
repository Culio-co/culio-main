import { v } from "convex/values";
import { makeFunctionReference } from "convex/server";
import { action } from "./_generated/server";

// One machine-only entry point. Its fixed operation list cannot invoke other app functions.
// Payloads are validated again by each internal function before database access.
export const run = action({
  args: {
    key: v.string(),
    operation: v.union(v.literal("byAccount"), v.literal("history"),
      v.literal("recordMessage"), v.literal("listCustomers"), v.literal("saveCustomer"),
      v.literal("captureContact"), v.literal("listContacts"), v.literal("setContactPhone")),
    payload: v.any(),
  },
  returns: v.any(),
  handler: async (ctx, args) => {
    const expected = process.env.CULIO_SERVICE_SECRET;
    if (!expected || expected.length < 32 || args.key !== expected) throw new Error("Unauthorized");
    switch (args.operation) {
      case "listContacts":
        return ctx.runQuery(makeFunctionReference<"query">("culioManualContacts:listContacts"), args.payload);
      case "captureContact":
      case "setContactPhone":
        return ctx.runMutation(makeFunctionReference<"mutation">(`culioManualContacts:${args.operation}`), args.payload);
      case "byAccount":
      case "history":
      case "listCustomers":
        return ctx.runQuery(makeFunctionReference<"query">(`culioManual:${args.operation}`), args.payload);
      case "recordMessage":
      case "saveCustomer":
        return ctx.runMutation(makeFunctionReference<"mutation">(`culioManual:${args.operation}`), args.payload);
    }
  },
});
