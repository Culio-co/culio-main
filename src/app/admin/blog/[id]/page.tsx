import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin-session";
import { PostEditor } from "@/components/admin/post-editor";
export const metadata: Metadata = { title: "Edit post · Culio", robots: { index: false, follow: false } };
export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminSession()).allowed) redirect("/admin/login");
  return <PostEditor key={(await params).id} id={(await params).id} />;
}
