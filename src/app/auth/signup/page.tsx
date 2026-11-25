import { inviteReturn } from "@/lib/invite-return"
import Image from "next/image"
import HalftoneBackground from "@/components/common/halftone-background"
import AuthCard from "@/components/common/auth-card"

const benefits = [
    { icon: "/assets/icons/capture-qualify-leads.png", title: "Capture and qualify leads", description: "Turn WhatsApp messages, QR codes, ads, and website enquiries into organized customer conversations." },
    { icon: "/assets/icons/bring-customers-back.png", title: "Bring customers back", description: "Send targeted promos, reminders, and winback campaigns to customers who have not visited in a while." },
    { icon: "/assets/icons/manage-enquiries.png", title: "Manage every enquiry", description: "Keep WhatsApp replies, follow-ups, bookings, quotes, and team handoffs in one shared inbox." },
]

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
    const next = inviteReturn((await searchParams).next)
    return (
        <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-white px-6 py-10 text-[#111] sm:px-10">
            <HalftoneBackground />
            <div className="grid w-full max-w-5xl items-center gap-12 md:grid-cols-[1.15fr_1fr] md:gap-16 lg:gap-24">
                <section className="order-2 mx-auto hidden w-full max-w-md md:order-1 md:block">
                    <h1 className="max-w-sm text-xl font-medium leading-snug tracking-tight lg:text-2xl">Culio helps businesses turn conversations into customers</h1>
                    <div className="mt-9 space-y-7">
                        {benefits.map(({ icon, title, description }) => (
                            <div key={title}>
                                <h2 className="flex items-center gap-2 text-sm font-medium"><Image src={icon} alt="" width={20} height={20} className="size-5 shrink-0 object-contain" />{title}</h2>
                                <p className="mt-1.5 text-sm leading-relaxed text-[#777]">{description}</p>
                            </div>
                        ))}
                    </div>
                </section>
                <div className="order-1 mx-auto w-full max-w-[360px] md:order-2"><AuthCard signup next={next} /></div>
            </div>
        </div>
    )
}
