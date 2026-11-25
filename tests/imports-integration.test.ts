import { createHash } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  addMember,
  createUser,
  createWorkspace,
  expectAppError,
  setupConvex,
  type TestConvex,
  type TestUser,
} from "./helpers/workspace";

afterEach(() => vi.useRealTimers());
const finish = (t: TestConvex) =>
  t.finishAllScheduledFunctions(vi.runAllTimers, 1000);
const consentChoice = "granted" as const;

async function upload(
  t: TestConvex,
  owner: TestUser,
  businessId: Id<"businesses">,
  text: string,
  campaignList = false,
) {
  const file = new Blob([text], { type: "text/csv" });
  const { grantId } = await owner.as.mutation(
    api.imports.mutations.generateUploadUrl,
    {
      businessId,
      size: file.size,
      sha256: createHash("sha256").update(text).digest("base64"),
    },
  );
  const fileStorageId = await t.run((ctx) => ctx.storage.store(file));
  const importId = await owner.as.mutation(api.imports.mutations.create, {
    businessId,
    grantId,
    fileStorageId,
    fileName: "customers.csv",
    campaignList,
  });
  const args = { businessId, importId };
  await finish(t);
  const upload = await owner.as.query(api.imports.queries.get, args);
  expect(upload?.status, upload?.error).toBe("mapping");
  await owner.as.mutation(api.imports.mutations.analyze, {
    ...args,
    mapping: upload!.mapping,
    dateFormat: "dmy",
  });
  await finish(t);
  const job = await owner.as.query(api.imports.queries.get, args);
  expect(job?.status, job?.error).toBe("ready");
  return { args, job: job! };
}

test("CSV jobs parse across chunks, review duplicates, preserve suppression and remain idempotent", async () => {
  vi.useFakeTimers();
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  const blocked = await owner.as.mutation(api.contacts.mutations.create, {
    businessId,
    phone: "+233241234567",
  });
  await owner.as.mutation(api.contacts.mutations.optOut, {
    businessId,
    contactId: blocked,
    channel: "sms",
  });
  const header =
    "Full name,Mobile number,Consent source,Last visit,Tags,Preferred service\r\n";
  const valid =
    'Ama Mensah,0241234568,Paper form,05/04/2026,"Returning,Newsletter",Delivery\r\n';
  const duplicate =
    'Ama,0241234568,Paper form,,,"' + "a".repeat(270) + '\r\nb"\r\n';
  const blockedRow = "Esi,+233241234567,Paper form,,,\r\n";
  const invalid = "=1+1,abc,Paper form,,,\r\n";
  const csv = header + valid + duplicate.repeat(502) + blockedRow + invalid;
  const first = await upload(t, owner, businessId, csv);
  expect(first.job.counts).toMatchObject({
    total: 505,
    invalid: 1,
    duplicatesInFile: 502,
    optedOut: 1,
  });
  expect(first.job.newContacts).toBe(1);

  const options = {
    duplicateStrategy: "skip" as const,
    consentChoice,
    tagIds: [],
    newTagNames: [],
    useDefaultTag: true,
  };
  await owner.as.mutation(api.imports.mutations.start, {
    ...first.args,
    ...options,
  });
  await finish(t);
  const completed = await owner.as.query(api.imports.queries.get, first.args);
  expect(completed).toMatchObject({
    status: "completed",
    processed: 505,
    counts: { imported: 1, skipped: 504 },
  });
  await t.run(async (ctx) => {
    const rows = await ctx.db.query("contacts").collect();
    expect(rows).toHaveLength(2);
    const contact = rows.find((row) => row._id !== blocked)!;
    expect(contact).toMatchObject({
      firstName: "Ama",
      lastName: "Mensah",
      consent: { status: "granted", source: "Paper form" },
    });
    expect(contact.tagIds).toHaveLength(3);
    expect(rows.find((row) => row._id === blocked)?.optOut.sms).toBeDefined();
    expect(
      (await ctx.db.query("notifications").collect()).some(
        (item) => item.type === "import_completed",
      ),
    ).toBe(true);
  });
  const errors = await owner.as.action(api.imports.actions.errors, first.args);
  expect(errors).toMatchObject({ count: 504, url: expect.any(String) });

  const second = await upload(t, owner, businessId, header + valid);
  expect(second.job.counts.duplicatesExisting).toBe(1);
  await owner.as.mutation(api.imports.mutations.start, {
    ...second.args,
    ...options,
  });
  await finish(t);
  expect(
    await owner.as.query(api.imports.queries.get, second.args),
  ).toMatchObject({
    status: "completed",
    counts: { imported: 0, updated: 0, skipped: 1 },
  });
  expect(await t.run((ctx) => ctx.db.query("contacts").collect())).toHaveLength(
    2,
  );
}, 30_000);

test("import validation enforces workspace ownership, required consent and contact capacity", async () => {
  vi.useFakeTimers();
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.invalid");
  const analyst = await createUser(t, "analyst@example.invalid");
  const outsider = await createUser(t, "outsider@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  await addMember(t, businessId, analyst, "analyst");
  const text = "Name,Phone\r\nKofi,0241234567\r\n";
  const grantRequest = {
    businessId,
    size: text.length,
    sha256: createHash("sha256").update(text).digest("base64"),
  };
  await expectAppError(
    analyst.as.mutation(api.imports.mutations.generateUploadUrl, grantRequest),
    "FORBIDDEN",
  );
  const { grantId } = await owner.as.mutation(
    api.imports.mutations.generateUploadUrl,
    grantRequest,
  );
  const wrongFile = await t.run((ctx) =>
    ctx.storage.store(
      new Blob([text.replace("Kofi", "Kwab")], { type: "text/csv" }),
    ),
  );
  await expectAppError(
    owner.as.mutation(api.imports.mutations.create, {
      businessId,
      grantId,
      fileStorageId: wrongFile,
      fileName: "customers.csv",
    }),
    "VALIDATION",
  );
  const { args } = await upload(t, owner, businessId, text);
  const start = {
    ...args,
    duplicateStrategy: "skip" as const,
    tagIds: [],
    newTagNames: [],
    useDefaultTag: false,
  };
  await expectAppError(
    outsider.as.mutation(api.imports.mutations.start, {
      ...start,
      consentChoice,
    }),
    "NOT_FOUND",
  );
  await expectAppError(
    owner.as.mutation(api.imports.mutations.start, {
      ...start,
      consentChoice: "unknown",
    }),
    "VALIDATION",
  );
  await t.run(async (ctx) => {
    const usage = await ctx.db
      .query("businessUsage")
      .withIndex("by_business", (q) => q.eq("businessId", businessId))
      .unique();
    await ctx.db.patch(usage!._id, { contactCount: 100 });
  });
  await expectAppError(
    owner.as.mutation(api.imports.mutations.start, { ...start, consentChoice }),
    "PLAN_LIMIT",
  );
  expect(await owner.as.query(api.imports.queries.get, args)).toMatchObject({
    status: "ready",
    remaining: 0,
  });
}, 15_000);

test("campaign mode creates a static segment and update fills empty fields", async () => {
  vi.useFakeTimers();
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  const contactId = await owner.as.mutation(api.contacts.mutations.create, {
    businessId,
    phone: "+233241234567",
    fields: { firstName: "Existing" },
  });
  await t.run((ctx) =>
    ctx.db.insert("billing", {
      userId: owner.id,
      plan: "culio",
      status: "active",
      currentPeriodEnd: Date.now() + 86_400_000,
      cancelAtPeriodEnd: false,
      eventCreatedAt: Date.now(),
      updatedAt: Date.now(),
    }),
  );
  const added = Array.from(
    { length: 201 },
    (_, index) => `Customer,QA,+23324125${String(index).padStart(4, "0")}\r\n`,
  ).join("");
  const { args } = await upload(
    t,
    owner,
    businessId,
    "First name,Last name,Phone\r\nDifferent,Mensah,0241234567\r\n" + added,
    true,
  );
  await owner.as.mutation(api.imports.mutations.start, {
    ...args,
    duplicateStrategy: "update",
    consentChoice: "service_only",
    tagIds: [],
    newTagNames: ["Returning"],
    useDefaultTag: false,
  });
  await finish(t);
  const job = await owner.as.query(api.imports.queries.get, args);
  expect(job).toMatchObject({
    status: "completed",
    counts: { imported: 201, updated: 1 },
  });
  expect(job?.segmentId).toBeDefined();
  await t.run(async (ctx) => {
    const segment = await ctx.db.get(job!.segmentId!);
    expect(segment).toMatchObject({ type: "static", contactCount: 202 });
    expect(await ctx.db.get(contactId)).toMatchObject({
      firstName: "Existing",
      lastName: "Mensah",
      consent: { status: "service_only" },
    });
  });
}, 15_000);
