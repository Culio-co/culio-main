import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-session";
import { AdminWorkspace } from "@/components/admin/admin-workspace";
export const metadata: Metadata = { title: "Blog CMS · Culio", robots: { index: false, follow: false } };
export default async function BlogAdminPage() {
  if (!(await getAdminSession()).allowed) redirect("/admin/login");
  return <AdminWorkspace initialModule="blog" />;
}
