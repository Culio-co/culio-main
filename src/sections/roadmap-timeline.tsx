
import { Timeline } from "@/components/common/timeline";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import Link from "next/link";


// Update Roadmap
export function RoadmapTimeline() {
    const data = [
        {
            content: (
                <div key="roadmap-0">
                    <div className="relative h-66 w-full border border-dashed border-edge bg-background md:h-72 lg:h-90">
                        <Image fill src="/assets/thumbnail.webp" className=" object-cover object-top border border-dashed border-white/10" quality={100} alt="Culio Dashboard Design" />
                    </div>
                    <h3 className="text-xl tracking-tight text-left mt-4 font-medium font-sans">
                        Culio Dashboard — UX & UI Design Complete
                    </h3>
                    <h4 className=" mt-2 mb-4 text-sm font-normal text-muted-foreground">
                        We&apos;ve wrapped up the full UX and UI design for the Culio Dashboard — your command center for conversations, leads, appointments, and follow-ups, all from one clean interface.
                    </h4>
                    <h4 className="text-sm font-normal text-muted-foreground pb-4">
                        From live chats and lead lists to bookings and team management, the screen is built so you can see every customer in one place. Engineering kicks off next.
                    </h4>
                    <Link href="/">
                        <Button>Join Waitlist</Button>
                    </Link>
                </div>
            ),
        },
        {
            content: (
                <div key="roadmap-1">
                    <div className="relative h-66 w-full border border-dashed border-edge bg-background md:h-72 lg:h-90">
                        <Image fill src="/assets/roadmap-1.png" className=" object-contain object-top-left md:object-top border border-dashed border-white/10" quality={100} alt="Changelog latest" />
                    </div>
                    <h3 className="text-xl tracking-tight text-left mt-4 font-medium font-sans">
                        Official WhatsApp Broadcast Engine Live
                    </h3>
                    <h4 className=" mt-2 mb-4 text-sm font-normal text-muted-foreground">
                        Our native WhatsApp Business API integration is now live, so Culio can reach your customers where they already talk.
                    </h4>
                    <h4 className="text-sm font-normal text-muted-foreground pb-4">
                        Send updates, answer questions, and follow up automatically. Broadcast offers and run marketing campaigns with messages and media your customers actually open.
                    </h4>
                    <Link href="/">
                        <Button>Join Waitlist</Button>
                    </Link>
                </div>
            ),
        },
    ];
    return (
        <div id="changelog" className="relative w-full scroll-mt-24 overflow-clip pb-20">
            <Timeline data={data} />
        </div>
    );
}
