import { isAuthenticated } from "@/lib/auth-server";
import { redirect } from "next/navigation";
export default async function SuccessPage() {
    if (!(await isAuthenticated())) redirect("/auth/signin");
    return <div className="flex min-h-dvh items-center justify-center bg-white text-2xl text-black">Success</div>;
}
