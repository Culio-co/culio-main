"use client"

import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { Button, buttonVariants } from "@/components/ui/button"
import Link from "next/link"
import { appHref } from "@/lib/site-urls"
import { motion } from "motion/react"

const Hero = () => {
    return (
        <section id="early-access" className="flex min-h-[calc(100vh-96px)] flex-col px-2 md:min-h-[calc(100vh-112px)]">
            <div className="screen-line-before screen-line-after relative mx-auto flex w-full flex-1 items-center justify-center border-x border-edge px-6 py-20 md:max-w-3xl md:px-8 lg:max-w-5xl lg:py-28 xl:max-w-6xl 2xl:max-w-7xl">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                    className="flex w-full flex-col items-center text-center"
                >
                    <h1 className="max-w-4xl text-balance text-3xl leading-[1.1] tracking-tighter md:text-4xl lg:text-5xl xl:text-6xl">
                        Your customers are already talking. Let AI handle the conversation.
                    </h1>
                    <p className="mt-6 max-w-2xl text-balance text-sm leading-relaxed tracking-tight text-muted-foreground md:text-lg">
                        Answer questions, qualify leads, book appointments, and follow up automatically. Culio brings your customer conversations together across WhatsApp, Instagram, your website, and more.
                    </p>
                    <div className="mt-9 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row">
                        <Link href={appHref("/sign-up")} className={buttonVariants({ size: "lg", className: "px-7" })}>
                            Get started for free
                        </Link>
                        <Button
                            type="button"
                            aria-haspopup="dialog"
                            variant="outline"
                            size="lg"
                            className="px-7"
                            onClick={openCulioSetupBooking}
                        >
                            Book a demo
                        </Button>
                    </div>
                </motion.div>
            </div>
        </section>
    )
}

export default Hero
