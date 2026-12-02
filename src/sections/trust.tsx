import { FRAME, SectionHeader } from "@/components/marketing/section-kit";
import { cn } from "@/lib/utils";
import { IconArrowRight, IconBrandWhatsapp, IconHandStop, IconLock, IconShieldCheckFilled, IconUsersGroup, type TablerIcon } from "@tabler/icons-react";
import Link from "next/link";

const ITEMS: { title: string; body: string; Icon: TablerIcon; href: string }[] = [
    {
        title: "Built on WhatsApp Business",
        body: "Culio connects through your Meta Business account, so messages go out the way WhatsApp expects them to.",
        Icon: IconBrandWhatsapp,
        href: "/legal/privacy#security",
    },
    {
        title: "Consent and opt-out built in",
        body: "STOP and similar replies opt people out on their own, and contacts without consent are left out of campaigns.",
        Icon: IconHandStop,
        href: "/legal/privacy#your-rights",
    },
    {
        title: "Your customers' data stays yours",
        body: "Encrypted in transit and at rest. Export your contacts or delete them whenever you want.",
        Icon: IconLock,
        href: "/legal/privacy#security",
    },
    {
        title: "Roles for your whole team",
        body: "Owners, admins, marketers and agents each see what they need, and every change is logged.",
        Icon: IconUsersGroup,
        href: "/legal/privacy#security",
    },
];

// Dividers for one column, a 2 × 2 grid, and one row of four.
const EDGES = ["", "border-t sm:border-t-0 sm:border-l", "border-t lg:border-t-0 lg:border-l", "border-t sm:border-l lg:border-t-0"];

export function Trust() {
    return (
        <section id="security" aria-labelledby="security-heading" className="overflow-clip">
            <div className={cn(FRAME, "border-t")}>
                <div className="px-4 pt-24 pb-16 sm:pt-28">
                    <SectionHeader
                        id="security-heading"
                        icon={IconShieldCheckFilled}
                        eyebrow="Trust"
                        title={
                            <>
                                Safe for your number,
                                <br />
                                fair to your customers
                            </>
                        }
                        description="Messaging that respects consent keeps your number in good standing and your customers on side."
                    />
                </div>
                <ul className="grid border-t border-dashed border-border sm:grid-cols-2 lg:grid-cols-4">
                    {ITEMS.map(({ title, body, Icon, href }, index) => (
                        <li
                            key={title}
                            className={cn("border-dashed border-border", EDGES[index])}
                        >
                            <Link href={href} className="group flex h-full flex-col p-6 transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:p-8">
                                <span className="grid size-10 place-items-center rounded-xl border border-border bg-background text-primary">
                                    <Icon aria-hidden="true" className="size-5" stroke={1.7} />
                                </span>
                                <h3 className="mt-6 text-lg font-medium tracking-tight">{title}</h3>
                                <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted-foreground">{body}</p>
                                <span className="mt-6 flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                                    Learn more
                                    <IconArrowRight aria-hidden="true" className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
