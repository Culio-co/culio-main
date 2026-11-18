import { isAuthenticated, fetchAuthQuery } from "@/lib/auth-server";
import { api } from "../../convex/_generated/api";
import { isApprovedAdmin } from "./admin-access";

export async function getAdminSession() {
  const configured = Boolean(process.env.CULIO_ADMIN_EMAILS?.trim());
  if (!(await isAuthenticated())) return { signedIn: false, allowed: false, configured };
  const user = await fetchAuthQuery(api.auth.getCurrentUser, {});
  return {
    signedIn: Boolean(user),
    allowed: isApprovedAdmin(user, process.env.CULIO_ADMIN_EMAILS),
    configured,
  };
}
