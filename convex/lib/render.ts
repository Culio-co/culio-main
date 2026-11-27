// `{{variable}}` rendering shared by the messaging engine and client previews (no server imports).

/** Custom field keys (also `{{custom.<key>}}` variables): plain ASCII identifiers. */
export const CUSTOM_FIELD_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

const VARIABLE = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g;

/** `{{first_name}}` substitution; unknown variables render as "". */
export function renderMessage(body: string, vars: Record<string, string>): string {
  return body.replace(VARIABLE, (_, name: string) => vars[name] ?? "");
}

/** Variable names used in a body, in order of first appearance. */
export function extractVariables(body: string): string[] {
  const names: string[] = [];
  for (const match of body.matchAll(VARIABLE)) if (!names.includes(match[1])) names.push(match[1]);
  return names;
}

/** Sample values for previews before a real contact is chosen. */
export const SAMPLE_VARIABLES: Record<string, string> = {
  first_name: "Ama", last_name: "Mensah", full_name: "Ama Mensah", business_name: "Your business", city: "Accra",
  preferred_service: "Braids", last_visit_date: "12 Sept 2026", branch_name: "Main branch", staff_name: "Esi", appointment_date: "Friday at 10:00",
};
