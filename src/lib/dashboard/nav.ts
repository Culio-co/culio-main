import {
  IconHome,
  IconInbox,
  IconUsers,
  IconFilter,
  IconSpeakerphone,
  IconBolt,
  IconTemplate,
  IconChartBar,
  IconMessage,
  IconPlug,
  IconSettings,
  IconCreditCard,
  IconUsersGroup,
  type Icon,
} from "@tabler/icons-react"
import type { Permission } from "../../../convex/core/permissions"
import { deepLinks } from "./deep-links"

type Destination = { label: string; href: string; permission?: Permission }
export const navigation: (Destination & { icon: Icon })[] = [
  { label: "Home", href: "/dashboard", icon: IconHome },
  { label: "Inbox", href: "/dashboard/inbox", icon: IconInbox, permission: "inbox.manage" },
  { label: "Contacts", href: "/dashboard/contacts", icon: IconUsers, permission: "contacts.view" },
  { label: "Segments", href: "/dashboard/segments", icon: IconFilter, permission: "campaigns.manage" },
  { label: "Campaigns", href: "/dashboard/campaigns", icon: IconSpeakerphone, permission: "campaigns.manage" },
  { label: "Automations", href: "/dashboard/automations", icon: IconBolt, permission: "automations.manage" },
  { label: "Templates", href: "/dashboard/templates", icon: IconTemplate, permission: "templates.manage" },
  { label: "Analytics", href: "/dashboard/analytics", icon: IconChartBar, permission: "analytics.view" },
  { label: "Channels", href: "/dashboard/channels", icon: IconMessage, permission: "channels.manage" },
  { label: "Integrations", href: "/dashboard/integrations", icon: IconPlug, permission: "integrations.manage" },
  { label: "Members", href: "/dashboard/members", icon: IconUsersGroup, permission: "team.manage" },
  { label: "Settings", href: "/dashboard/settings", icon: IconSettings, permission: "settings.manage" },
  { label: "Billing", href: "/dashboard/billing", icon: IconCreditCard, permission: "billing.view" },
]
export const createActions: (Destination & { feature?: string })[] = [
  {
    label: "New campaign",
    href: deepLinks.campaign(),
    permission: "campaigns.manage",
    feature: "campaign_builder",
  },
  {
    label: "New automation",
    href: deepLinks.automation(),
    permission: "automations.manage",
    feature: "automations",
  },
  { label: "Add contact", href: deepLinks.addContact, permission: "contacts.edit" },
  { label: "Import contacts", href: deepLinks.importContactsDialog, permission: "contacts.edit" },
  { label: "Create segment", href: deepLinks.segment, permission: "campaigns.manage" },
  { label: "Create template", href: deepLinks.template(), permission: "templates.manage" },
  { label: "Add team member", href: deepLinks.invite, permission: "team.manage" },
  { label: "Generate QR code", href: deepLinks.qr, permission: "channels.manage", feature: "qr_capture" },
]
export function isActive(path: string, href: string) {
  return path === href || (href !== "/dashboard" && path.startsWith(href + "/"))
}
