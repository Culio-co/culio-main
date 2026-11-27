"use client"

import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { Button, buttonVariants } from "@/components/ui/button"
import Link from "next/link"
import { appHref } from "@/lib/site-urls"
import { motion } from "motion/react"

const Cta = () => {
    return (
        <section className="px-2">
            <div className="screen-line-before relative mx-auto flex w-full flex-col items-center border-x border-edge px-4 py-20 text-center md:max-w-3xl md:py-28 lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl">
                <h2 className="max-w-3xl text-balance text-[40px] leading-[1.05] tracking-tighter lg:text-6xl xl:text-7xl">
                    Never miss another customer message.
                </h2>
                <p className="mt-4 max-w-prose text-balance text-sm tracking-tight text-muted-foreground lg:text-base">
                    Put your customer conversations on autopilot. Let Culio answer questions, capture leads, and book appointments while you focus on your business.
                </p>
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4 }}
                    className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row"
                >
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
                </motion.div>
            </div>
        </section>
    )
}

export default Cta
