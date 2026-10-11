"use client"

import { LeadForm } from "@/components/common/lead-form"
import { SuccessDialog } from "@/components/common/success-dialog"
import { Badge } from "@/components/ui/badge"
import { BorderBeam } from "@/components/ui/border-beam"
import { Button } from "@/components/ui/button"
import { useLenis } from "lenis/react"
import { motion } from "motion/react"
import { useState } from "react"

const Hero = () => {
    const [isSuccessOpen, setIsSuccessOpen] = useState(false)
    const lenis = useLenis()

    const handleSuccess = () => {
        setIsSuccessOpen(true)
    }

    const scrollToHowItWorks = () => {
        const target = document.getElementById("how-it-works-heading")
        if (!target) return
        if (lenis) {
            lenis.scrollTo(target, { offset: -96 })
        } else {
            target.scrollIntoView({ behavior: "smooth", block: "start" })
        }
    }

    return (
        <section className="flex flex-col min-h-[calc(100vh-96px)] md:min-h-[calc(100vh-112px)] px-2 ">
            <div
                className="screen-line-before screen-line-after relative flex-1 flex-col md:max-w-3xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl mx-auto flex w-full justify-between border-x border-edge after:z-1 after:transition-[background-color]"
            >
                <div className="grid w-full grid-cols-1 items-center gap-10 px-4 pt-12 pb-10 md:px-8 lg:grid-cols-2 lg:gap-12 lg:pt-20 lg:pb-16">
                    <div className="flex flex-col items-start">
                        <motion.div
                            initial={{ opacity: 0, y: 20, filter: "blur(10px)" }}
                            whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.4 }}
                        >
                            <Badge className="relative overflow-hidden">
                                <BorderBeam
                                    size={40}
                                    initialOffset={20}
                                    className="from-transparent via-primary to-transparent"
                                    transition={{
                                        type: "spring",
                                        stiffness: 60,
                                        damping: 20,
                                    }}
                                />
                                <aside className=" size-2 md:size-2.5 aspect-square bg-primary mr-1" />
                                Join the early access
                            </Badge>
                        </motion.div>

                        <h1 className="mt-4 max-w-xl text-balance text-left text-[40px] leading-[1.1] tracking-tighter lg:text-5xl xl:text-6xl">
                            Your customers are already talking. Let AI handle the conversation.
                        </h1>

                        <p className="mt-4 max-w-prose text-balance text-left font-sans text-sm tracking-tight text-muted-foreground lg:text-base">
                            Culio talks to your customers across WhatsApp, Instagram, your website, and other channels. Answering questions, qualifying leads, booking appointments, and following up automatically.
                        </p>

                        <motion.div
                            initial={{ opacity: 0, y: 20, filter: "blur(10px)" }}
                            whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.4, delay: 0.4 }}
                            className="mt-8 flex flex-col items-start gap-3"
                        >
                            <Button type="button" className="h-10 md:h-12 px-6" onClick={scrollToHowItWorks}>
                                See how it works
                            </Button>
                            <span className="uppercase font-mono text-xs text-muted-foreground">
                                Early access spots are limited.
                            </span>
                        </motion.div>
                    </div>

                    <motion.div
                        id="early-access"
                        initial={{ opacity: 0, y: 20, filter: "blur(10px)" }}
                        whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.4, delay: 0.3 }}
                        className="w-full max-w-lg justify-self-center border border-edge bg-white p-5 shadow-sm md:p-8 lg:justify-self-end"
                    >
                        <h2 className="text-3xl font-medium tracking-tighter md:text-4xl">
                            Get early access
                        </h2>
                        <p className="mt-1 mb-6 text-sm text-muted-foreground tracking-tight">
                            Tell us about your business and we&apos;ll be in touch as soon as a spot opens up.
                        </p>
                        <LeadForm onSuccess={handleSuccess} />
                    </motion.div>
                </div>
            </div>

            <SuccessDialog
                isOpen={isSuccessOpen}
                setIsOpen={setIsSuccessOpen}
            />
        </section>
    )
}

export default Hero
