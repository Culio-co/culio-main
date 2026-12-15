type Params = Record<string, string | undefined>
function link(path: string, values: Params = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  return "/dashboard/" + path + (params.size ? "?" + params : "")
}

export const deepLinks = {
  campaign: (options: { goal?: string; segmentId?: string; templateId?: string; contactIds?: string[] } = {}) => {
    if ((options.contactIds?.length ?? 0) > 50)
      throw new RangeError("Create a draft for selections over 50 contacts.")
    return link("campaigns/new", { ...options, contactIds: options.contactIds?.join(",") })
  },
  automation: (template?: string) => link("automations", { new: "1", template }),
  segment: link("segments/new"),
  template: (channel?: string, category?: string) => link("templates/new", { channel, category }),
  qr: link("channels/qr", { new: "1" }),
  whatsapp: link("channels/whatsapp"),
  sms: link("channels/sms"),
  credits: link("billing", { credits: "1" }),
  addContact: link("contacts", { new: "1" }),
  importContacts: link("contacts/import"),
  importContactsDialog: link("contacts/import", { dialog: "1" }),
  importContactsJson: link("contacts/import", { format: "json" }),
  contact: (id: string) => link("contacts/" + encodeURIComponent(id)),
  conversation: (id: string) => link("inbox/" + encodeURIComponent(id)),
  campaignDetail: (id: string) => link("campaigns/" + encodeURIComponent(id)),
  templateDetail: (id: string) => link("templates/" + encodeURIComponent(id)),
  segmentDetail: (id: string) => link("segments/" + encodeURIComponent(id)),
  automationDetail: (id: string) => link("automations/" + encodeURIComponent(id)),
  message: (contactId: string) => link("inbox", { contactId }),
  invite: link("members", { invite: "1" }),
  plans: (highlight?: string) => link("billing/plans", { highlight }),
}
