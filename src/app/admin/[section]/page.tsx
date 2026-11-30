import { AdminWorkspace } from "@/components/admin/admin-workspace";
import { getAdminSession } from "@/lib/admin-session";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Culio Admin",
  robots: { index: false, follow: false },
};

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section !== "customers") notFound();
  const session = await getAdminSession();
  if (!session.allowed) redirect("/admin/login");
  return <AdminWorkspace initialModule={section} />;
}
