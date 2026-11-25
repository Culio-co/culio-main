import type { Doc } from "../_generated/dataModel";
import { fail, isAppError } from "../lib/errors";
import { isDayKey, startOfDay } from "../lib/time";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_ROWS = 50_000;
export const MAX_COLUMNS = 128;
export const MAX_CELL_LENGTH = 10_000;

export const fields = [
  ["fullName", "Name (full)"],
  ["firstName", "First name"],
  ["lastName", "Last name"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["whatsapp", "WhatsApp available"],
  ["lastVisitAt", "Last visit or booking date"],
  ["tags", "Tags (comma-separated)"],
  ["preferredService", "Preferred service"],
  ["birthday", "Birthday"],
  ["consentSource", "Consent source"],
] as const;

const aliases: Record<string, string> = {
  name: "fullName",
  fullname: "fullName",
  customername: "fullName",
  contactname: "fullName",
  firstname: "firstName",
  givenname: "firstName",
  lastname: "lastName",
  surname: "lastName",
  familyname: "lastName",
  phone: "phone",
  phonenumber: "phone",
  mobile: "phone",
  mobilenumber: "phone",
  telephone: "phone",
  contactnumber: "phone",
  msisdn: "phone",
  email: "email",
  emailaddress: "email",
  whatsapp: "whatsapp",
  whatsappavailable: "whatsapp",
  lastvisit: "lastVisitAt",
  lastvisitat: "lastVisitAt",
  lastvisitdate: "lastVisitAt",
  bookingdate: "lastVisitAt",
  lastbookingdate: "lastVisitAt",
  tag: "tags",
  tags: "tags",
  preferredservice: "preferredService",
  service: "preferredService",
  birthday: "birthday",
  dateofbirth: "birthday",
  dob: "birthday",
  consentsource: "consentSource",
};

export function suggestMapping(headers: string[]): Doc<"imports">["mapping"] {
  const used = new Set<string>();
  return headers.flatMap((name, column) => {
    const field = aliases[name.toLowerCase().replace(/[^a-z0-9]/g, "")];
    if (!field || used.has(field)) return [];
    used.add(field);
    return [{ column, field }];
  });
}

type CustomField = Pick<
  Doc<"customFields">,
  "key" | "label" | "type" | "options"
>;
export type DateFormat = NonNullable<Doc<"imports">["dateFormat"]>;

export function validateMapping(
  mapping: Doc<"imports">["mapping"],
  headers: string[],
  custom: CustomField[],
) {
  const allowed = new Set<string>([
    ...fields.map(([key]) => key),
    ...custom.map((field) => "custom." + field.key),
  ]);
  const columns = new Set<number>();
  const targets = new Set<string>();
  for (const { column, field } of mapping) {
    if (
      !Number.isInteger(column) ||
      column < 0 ||
      column >= headers.length ||
      !allowed.has(field) ||
      columns.has(column) ||
      targets.has(field)
    )
      fail("VALIDATION", "Map each CSV column and contact field only once.");
    columns.add(column);
    targets.add(field);
  }
  if (!targets.has("phone"))
    fail("VALIDATION", "Map a column to Phone before continuing.");
}

function dateKey(value: string, format: DateFormat): string | undefined {
  if (isDayKey(value)) return value;
  if (format === "iso") return undefined;
  const match = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(value);
  if (!match) return undefined;
  const [, first, second, year] = match;
  const [month, day] = format === "dmy" ? [second, first] : [first, second];
  const result = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isDayKey(result) ? result : undefined;
}

function requiredDate(value: string, format: DateFormat, label: string) {
  const result = dateKey(value, format);
  if (!result) fail("VALIDATION", `Invalid date for ${label}.`);
  return result;
}

function flag(value: string) {
  switch (value.toLowerCase()) {
    case "yes":
    case "true":
    case "1":
    case "available":
      return "yes";
    case "no":
    case "false":
    case "0":
    case "unavailable":
      return "no";
    case "unknown":
      return "unknown";
    default:
      fail("VALIDATION", "WhatsApp available must be Yes, No, or Unknown.");
  }
}

type MappedDetails = Partial<
  Pick<
    Doc<"contacts">,
    | "firstName"
    | "lastName"
    | "email"
    | "whatsapp"
    | "preferredService"
    | "birthday"
    | "lastVisitAt"
    | "customFields"
  >
>;
export function rowValues(cells: string[], mapping: Doc<"imports">["mapping"]) {
  return Object.fromEntries(
    mapping.map(({ column, field }) => [field, cells[column]?.trim() ?? ""]),
  );
}

export function mappedContact(
  values: Record<string, string>,
  format: DateFormat,
  timezone: string,
  custom: CustomField[],
) {
  const patch: MappedDetails = {};
  const [firstName, ...lastName] = values.fullName?.split(/\s+/) ?? [];
  for (const [key, value] of [
    ["firstName", values.firstName || firstName],
    ["lastName", values.lastName || lastName.join(" ")],
    ["email", values.email],
    ["preferredService", values.preferredService],
  ] as const) {
    if (!value) continue;
    if (value.length > 320)
      fail("VALIDATION", `${key} is longer than 320 characters.`);
    patch[key] = value;
  }
  if (patch.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email))
    fail("VALIDATION", "Invalid email address.");
  if (values.whatsapp) patch.whatsapp = flag(values.whatsapp);
  if (values.lastVisitAt)
    patch.lastVisitAt = startOfDay(
      requiredDate(values.lastVisitAt, format, "Last visit"),
      timezone,
    );
  if (values.birthday) {
    const birthday = /^\d{2}-\d{2}$/.test(values.birthday)
      ? "2000-" + values.birthday
      : values.birthday;
    patch.birthday = requiredDate(birthday, format, "Birthday").slice(5);
  }
  const tags = [
    ...new Set(
      values.tags
        ?.split(",")
        .map((tag) => tag.trim())
        .filter(Boolean) ?? [],
    ),
  ];
  if (tags.length > 20 || tags.some((tag) => tag.length > 64))
    fail("VALIDATION", "Use up to 20 tags per row and 64 characters per tag.");
  if (values.consentSource?.length > 160)
    fail("VALIDATION", "Consent source is longer than 160 characters.");
  const customValues: Doc<"contacts">["customFields"] = {};
  for (const field of custom) {
    const value = values["custom." + field.key];
    if (!value) continue;
    switch (field.type) {
      case "date":
        customValues[field.key] = requiredDate(value, format, field.label);
        break;
      case "number": {
        const number = Number(value);
        if (!Number.isFinite(number))
          fail("VALIDATION", `Enter a number for ${field.label}.`);
        customValues[field.key] = number;
        break;
      }
      case "boolean": {
        try {
          const answer = flag(value);
          if (answer === "unknown") fail("VALIDATION", "Unknown boolean.");
          customValues[field.key] = answer === "yes";
        } catch (error) {
          if (!isAppError(error, "VALIDATION")) throw error;
          fail("VALIDATION", `Enter Yes or No for ${field.label}.`);
        }
        break;
      }
      case "select":
        if (!field.options?.includes(value))
          fail("VALIDATION", `Unknown option for ${field.label}.`);
        customValues[field.key] = value;
        break;
      case "text":
        customValues[field.key] = value;
        break;
    }
  }
  if (Object.keys(customValues).length) patch.customFields = customValues;
  return { patch, tags, consentSource: values.consentSource || "import" };
}

export function csvLine(values: string[]) {
  return (
    values
      .map((value) => {
        const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
        return '"' + safe.replaceAll('"', '""') + '"';
      })
      .join(",") + "\r\n"
  );
}
