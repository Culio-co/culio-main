import type { Metadata } from "next"
import Link from "next/link"
import { cn } from "@/lib/utils"

export const metadata: Metadata = {
    title: "System status | Culio",
    description: "Check whether the Culio website and workspace backend are reachable.",
    alternates: { canonical: "/status" },
}

async function checkWorkspaceReachability() {
    const deployment = process.env.NEXT_PUBLIC_CONVEX_URL
    if (!deployment) return false

    try {
        // Convex uses its public version endpoint for its own deployment health check.
        const response = await fetch(new URL("/version", deployment), {
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(2_000),
        })
        await response.body?.cancel()
        return response.ok
    } catch {
        return false
    }
}

function StatusRow({ label, reachable }: { label: string; reachable: boolean }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 sm:px-6">
            <dt className="font-medium text-foreground">{label}</dt>
            <dd className="flex items-center gap-2 text-sm text-muted-foreground">
                <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", reachable ? "bg-success" : "bg-muted-foreground")} />
                {reachable ? "Reachable" : "Could not verify"}
            </dd>
        </div>
    )
}

export default async function StatusPage() {
    const workspaceReachable = await checkWorkspaceReachability()

    return (
        <section className="mx-auto min-h-[calc(100svh-96px)] w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border px-5 py-16 sm:px-8 md:min-h-[calc(100svh-112px)] md:max-w-[calc(100%-8rem)] md:py-24 xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
            <div className="mx-auto max-w-2xl">
                <h1 className="text-4xl font-medium tracking-tighter md:text-6xl">System status</h1>
                <p className="mt-4 text-base text-muted-foreground md:text-lg">
                    A point-in-time check of Culio&apos;s website and workspace backend.
                </p>

                <dl className="mt-8 divide-y divide-dashed divide-border rounded-xl border border-dashed border-border bg-card md:mt-10">
                    <StatusRow label="Marketing website" reachable />
                    <StatusRow label="Workspace backend" reachable={workspaceReachable} />
                </dl>

                <Link href="/contact" className="mt-6 inline-flex min-h-10 items-center rounded-sm text-sm font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
                    Contact support
                </Link>
            </div>
        </section>
    )
}
