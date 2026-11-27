import { describe, test, expect, vi, afterEach } from "vitest";
import { api } from "../convex/_generated/api";
import {
  setupConvex,
  createWorkspace,
  createUser,
  addMember,
  expectAppError,
} from "./helpers/workspace";

async function setup() {
  const t = setupConvex(),
    owner = await createUser(t, "owner@example.com"),
    other = await createUser(t, "other@example.com"),
    agent = await createUser(t, "agent@example.com");
  const { businessId } = await createWorkspace(t, owner);
  await addMember(t, businessId, agent, "agent");
  return { t, owner, other, agent, businessId };
}
afterEach(() => vi.useRealTimers());
describe("contacts workspace API", () => {
  test("profile edits clear optional details and record channel consent sources", async () => {
    const { owner, businessId } = await setup();
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
      fields: { email: "old@example.com", firstName: "Esi" },
    });
    const args = { businessId, contactId };
    await owner.as.mutation(api.contacts.mutations.update, {
      ...args,
      fields: { firstName: "Ama" },
      clear: ["email"],
    });
    await owner.as.mutation(api.contacts.mutations.optOut, {
      ...args,
      channel: "sms",
      source: "in_person",
    });
    const profile = await owner.as.query(api.contacts.queries.get, args);
    expect(profile.contact.firstName).toBe("Ama");
    expect(profile.contact.email).toBeUndefined();
    expect(profile.consentHistory[0]).toMatchObject({
      channel: "sms",
      source: "in_person",
    });
  }, 15_000);

  test("profile tasks respect tenant and role boundaries and retain completed follow-ups", async () => {
    const { t, owner, other, agent, businessId } = await setup();
    const analyst = await createUser(t, "analyst@example.com");
    await addMember(t, businessId, analyst, "analyst");
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
    });
    const draft = {
      businessId,
      contactId,
      title: "Call back",
      note: "Confirm time",
      type: "follow_up" as const,
      dueAt: Date.now() + 60_000,
      assigneeUserId: agent.id,
    };
    await expectAppError(
      analyst.as.mutation(api.tasks.mutations.create, draft),
      "FORBIDDEN",
    );
    const taskId = await owner.as.mutation(api.tasks.mutations.create, draft);
    await expectAppError(
      other.as.mutation(api.tasks.mutations.complete, { businessId, taskId }),
      "NOT_FOUND",
    );
    await agent.as.mutation(api.tasks.mutations.reassign, {
      businessId,
      taskId,
      assigneeUserId: owner.id,
    });
    await agent.as.mutation(api.tasks.mutations.complete, {
      businessId,
      taskId,
    });
    const page = {
      businessId,
      contactId,
      paginationOpts: { cursor: null, numItems: 20 },
    };
    expect(
      (await analyst.as.query(api.contacts.profile.tasks, page)).page,
    ).toMatchObject([
      {
        _id: taskId,
        status: "done",
        note: "Confirm time",
        assigneeUserId: owner.id,
      },
    ]);
    await expectAppError(
      analyst.as.query(api.contacts.profile.messages, page),
      "FORBIDDEN",
    );

    const createdAt = Date.now();
    await t.run(async (ctx) => {
      const conversationId = await ctx.db.insert("conversations", {
        businessId,
        contactId,
        status: "open",
        assigneeUserId: null,
        lastMessageAt: createdAt,
        lastMessagePreview: "Hello",
        lastMessageDirection: "inbound",
        lastChannel: "sms",
        unreadCount: 1,
        needsReply: true,
        createdAt,
      });
      await ctx.db.insert("messages", {
        businessId,
        contactId,
        conversationId,
        channelType: "sms",
        direction: "inbound",
        kind: "text",
        body: "Hello",
        status: "received",
        attempts: 0,
        sourceType: "customer",
        createdAt,
      });
    });
    expect(
      (await agent.as.query(api.contacts.profile.messages, page)).page,
    ).toMatchObject([{ body: "Hello" }]);
    await expectAppError(
      other.as.query(api.contacts.profile.messages, page),
      "NOT_FOUND",
    );
  });
  test("updates rebuild search and combine filters across pages", async () => {
    const { owner, businessId } = await setup();
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
      fields: { firstName: "Ama" },
    });
    await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234568",
      fields: { firstName: "Esi", lifecycleStage: "customer" },
    });
    await owner.as.mutation(api.contacts.mutations.update, {
      businessId,
      contactId,
      fields: {
        firstName: "Akua",
        preferredService: "Delivery",
        lifecycleStage: "customer",
        sms: "yes",
      },
    });
    const list = (search: string) =>
      owner.as.query(api.contacts.queries.list, {
        businessId,
        filters: {
          search,
          preferredService: "Delivery",
          lifecycleStage: "customer",
          sms: "yes",
        },
        paginationOpts: { cursor: null, numItems: 50 },
      });
    expect((await list("Akua")).page.map((c) => c._id)).toEqual([contactId]);
    expect((await list("Ama")).page).toHaveLength(0);
  }, 15_000);
  test("deletion removes static membership and preserves suppression and consent evidence", async () => {
    const { t, owner, businessId } = await setup();
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
    });
    const segmentId = await owner.as.mutation(api.segments.mutations.create, {
      businessId,
      name: "Selected",
      type: "static",
      contactIds: [contactId],
    });
    await owner.as.mutation(api.contacts.mutations.setConsent, {
      businessId,
      contactId,
      status: "do_not_message",
      source: "in person",
    });
    expect(
      (
        await owner.as.query(api.contacts.queries.get, {
          businessId,
          contactId,
        })
      ).contact.consent.source,
    ).toBe("in person");
    await owner.as.mutation(api.contacts.mutations.bulk, {
      businessId,
      selection: { ids: [contactId] },
      action: { type: "delete" },
    });
    await t.run(async (ctx) => {
      expect((await ctx.db.get(segmentId))?.contactCount).toBe(0);
      expect(
        await ctx.db
          .query("segmentMembers")
          .withIndex("by_contact", (q) => q.eq("contactId", contactId))
          .first(),
      ).toBeNull();
      expect(
        await ctx.db
          .query("suppressions")
          .withIndex("by_business_phone", (q) =>
            q.eq("businessId", businessId).eq("phone", "+233241234567"),
          )
          .first(),
      ).toMatchObject({ channel: "all" });
    });
  });
  test("filtered batch jobs process a second page and notify the requester", async () => {
    vi.useFakeTimers();
    const { t, owner, businessId } = await setup();
    const seed = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
    });
    await t.run(async (ctx) => {
      const { _id, _creationTime, ...defaults } = (await ctx.db.get(seed))!;
      void _id;
      void _creationTime;
      for (let i = 0; i < 200; i++)
        await ctx.db.insert("contacts", {
          ...defaults,
          phone: "+23324000" + String(i).padStart(4, "0"),
        });
    });
    expect(
      await owner.as.action(api.contacts.actions.countMatches, {
        businessId,
        filters: { source: "manual" },
      }),
    ).toBe(201);
    const tagId = await owner.as.mutation(api.contacts.tags.create, {
      businessId,
      name: "Returning",
      color: "#112233",
    });
    const bulk = {
      businessId,
      selection: { filters: { source: "manual" as const } },
    };
    expect(
      await owner.as.mutation(api.contacts.mutations.bulk, {
        ...bulk,
        action: { type: "addTag", tagId },
      }),
    ).toMatchObject({ queued: true, processed: 200 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run((ctx) => ctx.db.get(tagId))).toMatchObject({
      contactCount: 201,
    });
    expect(
      await owner.as.mutation(api.contacts.mutations.bulk, {
        ...bulk,
        action: { type: "campaign" },
      }),
    ).toMatchObject({ queued: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    await t.run(async (ctx) => {
      expect(await ctx.db.query("campaigns").first()).toMatchObject({
        status: "draft",
        audience: { type: "contacts", contactCount: 201 },
      });
      expect(
        (await ctx.db.query("notifications").collect()).map((n) => n.title),
      ).toContain("Updated 201 contacts");
    });
  });
  test("exports a CSV for the requesting workspace, audits its size and expires the download", async () => {
    vi.useFakeTimers();
    const { t, owner, other, businessId } = await setup();
    await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
      fields: { firstName: "=1+1" },
    });
    const selection = { filters: {} };
    const direct = await owner.as.action(api.contacts.actions.export, {
      businessId,
      selection,
    });
    expect(direct).toMatchObject({ count: 1, url: expect.any(String) });
    const job = await owner.as.mutation(api.contacts.mutations.bulk, {
      businessId,
      selection,
      action: { type: "export" },
    });
    const args = { businessId, jobId: job.exportId! };
    await addMember(t, businessId, other, "admin");
    await expectAppError(
      other.as.query(api.contacts.exportData.status, args),
      "NOT_FOUND",
    );
    expect(
      await other.as.query(api.contacts.exportData.download, args),
    ).toBeNull();
    vi.advanceTimersByTime(1);
    await t.finishInProgressScheduledFunctions();
    expect(
      await owner.as.query(api.contacts.exportData.status, args),
    ).toMatchObject({ status: "ready", count: 1 });
    const file = await t.run(
      async (ctx) => (await ctx.db.get(args.jobId))!.file!,
    );
    const csv = await t.run(async (ctx) =>
      (await ctx.storage.get(file))?.text(),
    );
    expect(csv).toContain('"\'=1+1"');
    expect(csv).toContain('"\'+233241234567"');
    expect(
      (await t.run((ctx) => ctx.db.query("auditLog").collect()))
        .filter((a) => a.action === "contacts.exported")
        .map((a) => a.metadata?.count),
    ).toEqual([1, 1]);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    await expectAppError(
      owner.as.query(api.contacts.exportData.status, args),
      "NOT_FOUND",
    );
    expect(await t.run((ctx) => ctx.storage.get(file))).toBeNull();
  });
  test("tenant checks cover foreign ids inside writes and the plan limit aborts a create", async () => {
    const { t, owner, other, businessId } = await setup();
    const foreign = await createWorkspace(t, other);
    const foreignId = await other.as.mutation(api.contacts.mutations.create, {
      businessId: foreign.businessId,
      phone: "+233241234568",
    });
    await expectAppError(
      owner.as.mutation(api.contacts.mutations.update, {
        businessId,
        contactId: foreignId,
        fields: { firstName: "Wrong" },
      }),
      "NOT_FOUND",
    );
    const tagId = await owner.as.mutation(api.contacts.tags.create, {
      businessId,
      name: "Local",
      color: "#112234",
    });
    await expectAppError(
      owner.as.mutation(api.contacts.mutations.bulk, {
        businessId,
        selection: { ids: [foreignId] },
        action: { type: "addTag", tagId },
      }),
      "NOT_FOUND",
    );
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234569",
    });
    await expectAppError(
      owner.as.mutation(api.contacts.mutations.update, {
        businessId,
        contactId,
        fields: { branchId: foreign.branchId },
      }),
      "NOT_FOUND",
    );
    await t.run(async (ctx) => {
      const usage = await ctx.db
        .query("businessUsage")
        .withIndex("by_business", (q) => q.eq("businessId", businessId))
        .unique();
      await ctx.db.patch(usage!._id, { contactCount: 1000000 });
    });
    await expectAppError(
      owner.as.mutation(api.contacts.mutations.create, {
        businessId,
        phone: "+233241234567",
      }),
      "PLAN_LIMIT",
    );
    expect(
      (
        await owner.as.query(api.contacts.queries.list, {
          businessId,
          paginationOpts: { cursor: null, numItems: 50 },
        })
      ).page,
    ).toHaveLength(1);
  });
  test("tag deletion cleans up assignments and opt-in records a consent source", async () => {
    vi.useFakeTimers();
    const { t, owner, businessId } = await setup();
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
    });
    const tagId = await owner.as.mutation(api.contacts.tags.create, {
      businessId,
      name: "Old",
      color: "#112233",
    });
    await owner.as.mutation(api.contacts.tags.update, {
      businessId,
      tagId,
      name: "New",
      color: "#445566",
    });
    await owner.as.mutation(api.contacts.mutations.bulk, {
      businessId,
      selection: { ids: [contactId] },
      action: { type: "addTag", tagId },
    });
    await owner.as.mutation(api.contacts.tags.remove, { businessId, tagId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run((ctx) => ctx.db.get(tagId))).toBeNull();
    const args = { businessId, contactId };
    await owner.as.mutation(api.contacts.mutations.optOut, {
      ...args,
      channel: "all",
    });
    await owner.as.mutation(api.contacts.mutations.optIn, {
      ...args,
      channel: "all",
      source: "signed form",
    });
    const noteId = await owner.as.mutation(api.contacts.mutations.addNote, {
      ...args,
      body: "Reconfirmed",
    });
    await owner.as.mutation(api.contacts.mutations.deleteNote, {
      ...args,
      noteId,
    });
    const profile = await owner.as.query(api.contacts.queries.get, args);
    expect(profile.contact).toMatchObject({
      tagIds: [],
      optOut: {},
      consent: { status: "granted", source: "signed form" },
    });
    expect(profile.notes).toEqual([]);
  });
  test("concurrent creates preserve tenant phone uniqueness and identify the existing contact", async () => {
    const { owner, businessId } = await setup();
    const a = {
      businessId,
      phone: "+233241234567",
      fields: { firstName: "Akua" },
    };
    const results = await Promise.allSettled([
      owner.as.mutation(api.contacts.mutations.create, a),
      owner.as.mutation(api.contacts.mutations.create, a),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rows = await owner.as.query(api.contacts.queries.list, {
      businessId,
      paginationOpts: { cursor: null, numItems: 50 },
    });
    expect(rows.page).toHaveLength(1);
    expect(
      await expectAppError(
        owner.as.mutation(api.contacts.mutations.create, a),
        "CONFLICT",
      ),
    ).toMatchObject({ contactId: rows.page[0]._id });
  });
  test("workspace membership guards every contact surface and editors cannot export or delete", async () => {
    const { owner, agent, other, businessId } = await setup();
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId,
      phone: "+233241234567",
    });
    const id = { businessId, contactId };
    await expectAppError(
      other.as.query(api.contacts.queries.get, id),
      "NOT_FOUND",
    );
    await expectAppError(
      other.as.mutation(api.contacts.mutations.addNote, {
        ...id,
        body: "private",
      }),
      "NOT_FOUND",
    );
    await expectAppError(
      other.as.mutation(api.contacts.tags.create, {
        businessId,
        name: "VIP",
        color: "#112233",
      }),
      "NOT_FOUND",
    );
    await expectAppError(
      agent.as.mutation(api.contacts.mutations.bulk, {
        businessId,
        selection: { ids: [contactId] },
        action: { type: "delete" },
      }),
      "FORBIDDEN",
    );
    await expect(
      agent.as.action(api.contacts.actions.export, {
        businessId,
        selection: { ids: [contactId] },
      }),
    ).rejects.toThrow();
    const tagId = await owner.as.mutation(api.contacts.tags.create, {
      businessId,
      name: "VIP",
      color: "#112233",
    });
    await agent.as.mutation(api.contacts.mutations.bulk, {
      businessId,
      selection: { ids: [contactId] },
      action: { type: "addTag", tagId },
    });
    await agent.as.mutation(api.contacts.mutations.addNote, {
      ...id,
      body: "Call back",
    });
    const p = await owner.as.query(api.contacts.queries.list, {
      businessId,
      filters: { tagIds: [tagId] },
      paginationOpts: { cursor: null, numItems: 50 },
    });
    expect(p.page.map((c) => c._id)).toEqual([contactId]);
    const profile = await owner.as.query(api.contacts.queries.get, id);
    expect(profile.notes[0].body).toBe("Call back");
    await agent.as.mutation(api.contacts.mutations.optOut, {
      ...id,
      channel: "all",
    });
    await owner.as.mutation(api.contacts.mutations.bulk, {
      businessId,
      selection: { ids: [contactId] },
      action: { type: "delete" },
    });
    expect(
      (
        await owner.as.query(api.contacts.queries.list, {
          businessId,
          paginationOpts: { cursor: null, numItems: 50 },
        })
      ).page,
    ).toEqual([]);
  });
});
