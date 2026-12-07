import {
    PiChatCenteredTextDuotone,
    PiSwapDuotone,
    PiUserCirclePlusDuotone,
} from "react-icons/pi"

import AuthCard from "@/components/auth/auth-card"
import { AuthScreen } from "@/components/auth/auth-shell"
import { hasSocialSignInError, redirectSignedInUser } from "@/lib/auth-page-redirect"
import { inviteReturn } from "@/lib/invite-return"

const benefits = [
    {
        icon: PiUserCirclePlusDuotone,
        title: "Capture and qualify leads",
        description:
            "Turn WhatsApp messages, QR codes, ads, and website enquiries into organized customer conversations.",
    },
    {
        icon: PiSwapDuotone,
        title: "Bring customers back",
        description:
            "Send targeted promos, reminders, and winback campaigns to customers who have not visited in a while.",
    },
    {
        icon: PiChatCenteredTextDuotone,
        title: "Manage every enquiry",
        description:
            "Keep WhatsApp replies, follow-ups, bookings, quotes, and team handoffs in one shared inbox.",
    },
]

export default async function SignUpPage({
    searchParams,
}: {
    searchParams: Promise<{ provider?: string | string[]; error?: string | string[]; next?: string }>
}) {
    const params = await searchParams
    const next = inviteReturn(params.next)
    if (!hasSocialSignInError(params.provider, params.error)) await redirectSignedInUser({ next })

    return (
        <AuthScreen className="py-10 sm:px-10">
            <div
                className="grid w-full max-w-5xl place-items-center gap-12
                           md:grid-cols-[1.15fr_1fr] md:gap-16 lg:gap-24"
            >
                <section className="hidden w-full max-w-md md:block">
                    <h1 className="max-w-sm text-xl font-medium tracking-tight lg:text-2xl">
                        Culio helps businesses turn conversations into customers
                    </h1>
                    <div className="mt-9 space-y-7">
                        {benefits.map(({ icon: Icon, title, description }) => (
                            <div key={title}>
                                <h2 className="flex items-center gap-2 text-sm md:text-base font-medium">
                                    <Icon
                                        aria-hidden="true"
                                        className="size-5 md:size-6 shrink-0 text-primary"
                                    />
                                    {title}
                                </h2>
                                <p className="mt-1.5 text-xs md:text-sm leading-relaxed text-balance text-muted-foreground">
                                    {description}
                                </p>
                            </div>
                        ))}
                    </div>
                </section>
                <AuthCard signup callbackProvider={params.provider} callbackError={params.error} next={next} />
            </div>
        </AuthScreen>
    )
}
