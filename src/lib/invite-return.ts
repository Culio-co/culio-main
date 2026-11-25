export function inviteReturn(value: unknown) {
  return typeof value === "string" && /^\/invite\/[a-f0-9-]{72}$/.test(value) ? value : undefined
}

export function withInviteReturn(path: string, next?: string) {
  return next ? path + (path.includes("?") ? "&" : "?") + "next=" + encodeURIComponent(next) : path
}
