export function isAdminEmail(email: string, approvedEmails: string | undefined) {
  const normalized = email.trim().toLowerCase();
  return !!normalized && !!approvedEmails?.split(",").some(item => item.trim().toLowerCase() === normalized);
}

export function isApprovedAdmin(
  user: { email: string; emailVerified: boolean } | null,
  approvedEmails: string | undefined,
) {
  if (!user?.emailVerified) return false;
  return isAdminEmail(user.email, approvedEmails);
}
