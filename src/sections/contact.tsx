"use client"

import { IconCircleCheckFilled, IconMessageCircleFilled } from "@tabler/icons-react"
import { motion, MotionConfig, useReducedMotion } from "motion/react"
import Image from "next/image"

import HalftoneBackground from "@/components/auth/halftone-background"
import { AuthPanel } from "@/components/auth/auth-shell"
import { ContactForm } from "@/components/common/contact-form"
import { Eyebrow, FRAME } from "@/components/marketing/section-kit"
import { cn } from "@/lib/utils"
import { TESTIMONIALS } from "@/sections/testimonials"

const enterEase = [0.22, 1, 0.36, 1] as const

const EMAIL = "contact@culio.co"

const POINTS = ["WhatsApp setup help", "Plans for teams", "Contact list imports", "Real people reply"]

const REVIEW = TESTIMONIALS[0]

/**
 * The top of /contact: the pitch, what we can help with and a customer quote on the left,
 * the message form in an auth-style card on the right.
 */
export default function Contact() {
    const reduced = useReducedMotion()

    const rise = (delay: number) => ({
        initial: reduced ? false : { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.8, ease: enterEase, delay },
    })

    return (
        <MotionConfig reducedMotion="user">
            <section aria-labelledby="contact-title" className="relative isolate flex flex-1 flex-col overflow-clip">
                <div aria-hidden="true" className={cn(FRAME, "pointer-events-none absolute inset-x-0 top-0 -z-10 border-x-0 h-56 overflow-hidden sm:h-64")}>
                    <HalftoneBackground subtle />
                </div>

                <div className={cn(FRAME, "grid flex-1 gap-10 px-5 py-16 sm:px-8 md:py-20 lg:py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-[minmax(0,1.5fr)_auto_auto_minmax(0,1fr)] lg:gap-x-12 lg:gap-y-0 lg:px-10 xl:gap-x-16 xl:px-12")}>
                    {/* Phones: intro, form, then the quote. Wider: intro over the quote on the left, form on the right, both set in the space above the industries strip. Spare height goes 1.5 : 1 above and below, so the content sits a little low when there is room and nothing moves when there isn't. */}
                    <div className="lg:col-start-1 lg:row-start-2">
                        <div className="relative isolate w-fit max-w-full before:pointer-events-none before:absolute before:-inset-3 before:-z-10 before:rounded-2xl before:bg-background before:shadow-[0_0_1rem_1rem_var(--background)]">
                            <Eyebrow icon={IconMessageCircleFilled} open>Contact</Eyebrow>
                            <motion.h1
                                id="contact-title"
                                initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(8px)" }}
                                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                                transition={{ duration: 0.8, ease: enterEase }}
                                className="mt-4 text-4xl font-medium tracking-tight text-balance md:text-5xl"
                            >
                                Talk to <span className="text-primary">us</span>
                            </motion.h1>
                        </div>

                        <motion.p {...rise(0.1)} className="mt-5 max-w-md text-base text-pretty text-muted-foreground md:text-lg">
                            Tell us about your business and how customers reach you today. We&apos;ll help you set up WhatsApp, pick a plan and get your team answering from one inbox.
                        </motion.p>

                        <motion.ul {...rise(0.15)} className="mt-8 grid max-w-lg gap-x-4 gap-y-3.5 sm:grid-cols-2">
                            {POINTS.map((point) => (
                                <li key={point} className="flex items-center gap-2.5 text-[15px]">
                                    <IconCircleCheckFilled aria-hidden="true" className="size-5 shrink-0 text-primary" />
                                    {point}
                                </li>
                            ))}
                        </motion.ul>
                    </div>

                    <motion.div {...rise(0.15)} className="w-full lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:flex lg:flex-col lg:before:flex-[1.5] lg:before:content-[''] lg:after:flex-1 lg:after:content-[''] 2xl:px-10 3xl:px-14">
                        <AuthPanel
                            labelledBy="contact-form-title"
                            className="mx-auto max-w-lg lg:max-w-none"
                            footer={
                                <>
                                    Prefer email? Write to{" "}
                                    <a href={`mailto:${EMAIL}`} className="text-primary hover:underline hover:underline-offset-3">
                                        {EMAIL}
                                    </a>
                                </>
                            }
                        >
                            <h2 id="contact-form-title" className="text-xl font-medium tracking-tight">
                                Send us a message
                            </h2>
                            <p className="mt-1 mb-6 text-sm text-muted-foreground">We&apos;ll reply by email or phone.</p>
                            <ContactForm />
                        </AuthPanel>
                    </motion.div>

                    <div className="lg:col-start-1 lg:row-start-3 lg:pt-10">
                        <motion.figure {...rise(0.2)} className="max-w-lg rounded-2xl border bg-card p-6 shadow-xs md:p-7">
                            <blockquote className="text-base leading-relaxed text-pretty">&ldquo;{REVIEW.quote}&rdquo;</blockquote>
                            <figcaption className="mt-5 flex items-center gap-3">
                                <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-muted ring-1 ring-border ring-inset">
                                    {REVIEW.avatar && <Image src={REVIEW.avatar} width={40} height={40} alt="" unoptimized className="size-full object-cover" />}
                                </span>
                                <span className="text-sm">
                                    <span className="block font-medium">{REVIEW.name}</span>
                                    <span className="text-muted-foreground">{REVIEW.business}</span>
                                </span>
                            </figcaption>
                        </motion.figure>
                    </div>
                </div>
            </section>
        </MotionConfig>
    )
}
