export function isApprovedAdmin(
  user: { email: string; emailVerified: boolean } | null,
  approvedEmails: string | undefined,
) {
  if (!user?.emailVerified) return false;
  const email = user.email.trim().toLowerCase();
  return !!email && !!approvedEmails?.split(",").some(item => item.trim().toLowerCase() === email);
}
