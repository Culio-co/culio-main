import type { Metadata } from "next"
import { SlashSeparator } from "@/components/common/slash-separator"

export const metadata: Metadata = {
    title: "Blog | Culio",
    description: "News, ideas, and practical advice on customer conversations and business automation from Culio.",
}

export default function BlogPage() {
    return (
        <div className="w-full overflow-x-hidden">
            <SlashSeparator />
            <section className="screen-line-before screen-line-after mx-auto min-h-[60vh] w-full border-x border-edge px-6 py-16 md:max-w-3xl md:px-8 lg:max-w-5xl lg:py-24 xl:max-w-6xl 2xl:max-w-7xl">
                <p className="mb-4 font-mono text-xs uppercase tracking-wider text-primary">The Culio Blog</p>
                <h1 className="text-4xl tracking-tighter md:text-6xl">Better conversations. Better business.</h1>
                <p className="mt-5 max-w-2xl text-muted-foreground">Ideas, updates, and practical advice on customer communication and automation.</p>
                <div className="mt-12 border-t border-edge pt-8">
                    <h2 className="text-xl font-medium tracking-tight">Our first posts are on the way.</h2>
                    <p className="mt-2 text-sm text-muted-foreground">Check back soon for the latest from Culio.</p>
                </div>
            </section>
        </div>
    )
}
