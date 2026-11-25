import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { Actor } from "../core/tenancy";
import { fail } from "../lib/errors";

// Phase 1 implements workflow writes, notifications and events together.
export const assignConversation: (
  ctx: MutationCtx,
  args: {
    conversationId: Id<"conversations">;
    assigneeUserId: string | null | "auto";
    actor: Actor;
  },
) => Promise<void> = async () => fail("CONFLICT", "Conversation assignment is not available yet.");
export const setConversationStatus: (
  ctx: MutationCtx,
  args: {
    conversationId: Id<"conversations">;
    status: Doc<"conversations">["status"];
    actor: Actor;
  },
) => Promise<void> = async () => fail("CONFLICT", "Conversation status changes are not available yet.");
export const recordConversion: (
  ctx: MutationCtx,
  args: {
    businessId: Id<"businesses">;
    contactId: Id<"contacts">;
    conversationId?: Id<"conversations">;
    type: Doc<"conversions">["type"];
    valueMinor?: number;
    note?: string;
    actor: Actor;
  },
) => Promise<Id<"conversions">> = async () => fail("CONFLICT", "Conversion recording is not available yet.");
