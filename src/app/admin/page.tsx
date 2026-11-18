import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/admin/admin-workspace";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-session";

export const metadata: Metadata = {
  title: "Culio Admin",
  description: "Culio's internal workspace for blog content and customers.",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const session = await getAdminSession();
  if (!session.allowed) redirect("/admin/login");
  return <AdminWorkspace />;
}
