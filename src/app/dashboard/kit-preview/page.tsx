import { notFound } from "next/navigation"
import { KitPreview } from "@/components/dashboard/kit/preview"

export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound()
  return <KitPreview />
}
