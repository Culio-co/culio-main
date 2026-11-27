import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-session";
import { AdminLogin } from "@/components/admin/admin-login";

export const metadata: Metadata = {
  title: "Admin sign in | Culio",
  description: "Sign in to Culio's private admin workspace.",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [session, params] = await Promise.all([getAdminSession(), searchParams]);
  if (session.allowed) redirect("/admin");
  const notice =
    params.error === "google"
      ? "Google sign-in didn't finish. Please try again."
      : session.signedIn
        ? session.configured
          ? "This account doesn't have admin access. Use your approved Google account."
          : "Admin access is being set up. Your account hasn't been approved yet."
        : "";
  return <AdminLogin signedIn={session.signedIn} initialNotice={notice} />;
}
