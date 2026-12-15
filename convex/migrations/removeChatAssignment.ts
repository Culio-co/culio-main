import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { OWNER_ASSIGNEE, type Graph } from "../automations/graph";

/**
 * One-off cleanup after chat assignment was removed. Run once per deployment:
 *   npx convex run migrations/removeChatAssignment:run
 * It clears the old assignee fields, the auto-assign settings, and the "Assign conversation"
 * automation blocks, one page at a time. Then the deprecated schema fields can be deleted.
 */
const steps = ["conversations", "captureLinks", "conversions", "businessSettings", "automations"] as const;
const pageSize = 100;

const ASSIGN_BLOCK = "assign_conversation";

/** Drops assign blocks (re-linking their incoming edges to the next block) and retargets legacy task assignees. */
export function stripAssignment(graph: Graph): Graph | null {
  let changed = false;
  let edges = graph.edges;
  for (const node of graph.nodes.filter(row => row.type === ASSIGN_BLOCK)) {
    const next = edges.find(edge => edge.source === node.id)?.target;
    edges = edges.flatMap(edge => {
      if (edge.source === node.id) return [];
      if (edge.target !== node.id) return [edge];
      return next ? [{ ...edge, target: next }] : [];
    });
    changed = true;
  }
  const nodes = graph.nodes.flatMap(node => {
    if (node.type === ASSIGN_BLOCK) return [];
    if (node.type === "create_task" && node.config.assignee === "conversation_assignee") {
      changed = true;
      return [{ ...node, config: { ...node.config, assignee: OWNER_ASSIGNEE } }];
    }
    return [node];
  });
  return changed ? { nodes, edges } : null;
}

async function clean(ctx: MutationCtx, step: (typeof steps)[number], cursor: string | null) {
  switch (step) {
    case "conversations": {
      const page = await ctx.db.query("conversations").paginate({ cursor, numItems: pageSize });
      for (const row of page.page) if (row.assigneeUserId !== undefined) await ctx.db.patch(row._id, { assigneeUserId: undefined });
      return page;
    }
    case "captureLinks": {
      const page = await ctx.db.query("captureLinks").paginate({ cursor, numItems: pageSize });
      for (const row of page.page) if (row.assigneeUserId !== undefined) await ctx.db.patch(row._id, { assigneeUserId: undefined });
      return page;
    }
    case "conversions": {
      const page = await ctx.db.query("conversions").paginate({ cursor, numItems: pageSize });
      for (const row of page.page) if (row.assigneeUserId !== undefined) await ctx.db.patch(row._id, { assigneeUserId: undefined });
      return page;
    }
    case "businessSettings": {
      const page = await ctx.db.query("businessSettings").paginate({ cursor, numItems: pageSize });
      for (const row of page.page) {
        if (row.messaging.autoAssign === undefined) continue;
        // patch replaces the whole `messaging` object, so the copy without autoAssign drops it.
        const messaging = { ...row.messaging };
        delete messaging.autoAssign;
        await ctx.db.patch(row._id, { messaging });
      }
      return page;
    }
    case "automations": {
      const page = await ctx.db.query("automations").paginate({ cursor, numItems: pageSize });
      for (const row of page.page) {
        const graph = stripAssignment(row.graph);
        const publishedGraph = row.publishedGraph && stripAssignment(row.publishedGraph);
        if (graph || publishedGraph)
          await ctx.db.patch(row._id, { ...(graph && { graph }), ...(publishedGraph && { publishedGraph }) });
      }
      return page;
    }
  }
}

export const run = internalMutation({
  args: { step: v.optional(v.number()), cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.null(),
  handler: async (ctx, { step = 0, cursor = null }) => {
    const name = steps[step];
    if (!name) return null;
    const page = await clean(ctx, name, cursor);
    await ctx.scheduler.runAfter(0, internal.migrations.removeChatAssignment.run,
      page.isDone ? { step: step + 1, cursor: null } : { step, cursor: page.continueCursor });
    return null;
  },
});
