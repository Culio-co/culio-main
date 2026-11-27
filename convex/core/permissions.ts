// Spec §5.2. Pure module with no Convex server imports, so the client can import it too:
// `import { can } from "@/../convex/core/permissions"` (or a relative path).

export const ROLES = ["owner", "admin", "marketer", "agent", "analyst"] as const;
export type Role = (typeof ROLES)[number];

const MATRIX = {
  "contacts.view": ["owner", "admin", "marketer", "agent", "analyst"],
  "contacts.edit": ["owner", "admin", "marketer", "agent"],
  "contacts.export": ["owner", "admin", "marketer"],
  "contacts.delete": ["owner", "admin"],
  "campaigns.manage": ["owner", "admin", "marketer"],
  "campaigns.send": ["owner", "admin", "marketer"],
  "campaigns.approve": ["owner", "admin"],
  "automations.manage": ["owner", "admin", "marketer"],
  "templates.manage": ["owner", "admin", "marketer"],
  "inbox.manage": ["owner", "admin", "marketer", "agent"],
  "analytics.view": ["owner", "admin", "marketer", "analyst"],
  "channels.manage": ["owner", "admin"],
  "integrations.manage": ["owner", "admin"],
  "settings.manage": ["owner", "admin"],
  "team.manage": ["owner", "admin"],
  "billing.view": ["owner", "admin"],
  "billing.manage": ["owner"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof MATRIX;
export const PERMISSIONS = Object.keys(MATRIX) as Permission[];

/** True when `role` has `permission`. Unknown roles or permissions are denied. */
export function can(role: Role, permission: Permission): boolean {
  const allowed: readonly Role[] | undefined = MATRIX[permission];
  return allowed !== undefined && allowed.includes(role);
}

/** Every permission granted to `role`, in matrix order. */
export function permissionsFor(role: Role): Permission[] {
  return PERMISSIONS.filter(permission => can(role, permission));
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner", admin: "Admin", marketer: "Marketer", agent: "Agent", analyst: "Analyst",
};
