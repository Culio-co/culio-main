import { SlashSeparator } from "@/components/common/slash-separator"
import Link from "next/link"

const legalLinks = [
    { title: "Privacy Policy", href: "/privacy" },
    { title: "Terms and Conditions", href: "/terms" },
]

const Footer = () => {
    return (
        <aside className="w-full overflow-hidden">
            <SlashSeparator />
            <footer className='z-50 max-w-screen overflow-x-hidden bg-background px-2 pb-2 border-t border-edge'>
                <div
                    className="screen-line-before screen-line-after md:max-w-3xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl mx-auto flex flex-col lg:flex-row h-fit lg:h-16 py-4 lg:py-0 items-center justify-between gap-3 border-x border-edge px-4 after:z-1 after:transition-[background-color] sm:gap-4"
                >
                    <span className=" text-xs md:text-sm text-foreground font-mono uppercase">© 2026 Culio. All Rights reserved.</span>

                    <nav aria-label="Legal" className="flex items-center gap-4 md:gap-6">
                        {legalLinks.map(({ title, href }) => (
                            <Link
                                key={href}
                                href={href}
                                className="text-xs md:text-sm font-mono uppercase text-muted-foreground transition-colors hover:text-primary"
                            >
                                {title}
                            </Link>
                        ))}
                    </nav>

                    <span className=" text-xs md:text-sm text-foreground font-mono uppercase">A Bhyte Software Company</span>
                </div>
            </footer>
        </aside>
    )
}

export default Footer
