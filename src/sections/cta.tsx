"use client"

import { Badge } from "@/components/ui/badge"
import { BorderBeam } from "@/components/ui/border-beam"
import { Button } from "@/components/ui/button"
import { useLenis } from "lenis/react"
import { motion } from "motion/react"

const Cta = () => {
    const lenis = useLenis()

    const scrollToForm = () => {
        const target = document.getElementById("early-access")
        if (!target) return
        if (lenis) {
            lenis.scrollTo(target, { offset: -128 })
        } else {
            target.scrollIntoView({ behavior: "smooth", block: "center" })
        }
    }

    return (
        <section className="px-2">
            <div className="screen-line-before relative mx-auto flex w-full flex-col items-center border-x border-edge px-4 py-20 text-center md:max-w-3xl md:py-28 lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl">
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
                        />
                        <aside className="mr-1 aspect-square size-2 bg-primary md:size-2.5" />
                        Early access
                    </Badge>
                </motion.div>

                <h2 className="mt-4 max-w-3xl text-[40px] leading-[1.05] tracking-tighter text-balance lg:text-6xl xl:text-7xl">
                    Never miss another customer message.
                </h2>

                <p className="mt-4 max-w-prose text-sm tracking-tight text-balance text-muted-foreground lg:text-base">
                    Join the businesses getting Culio first. We&apos;ll set it up on your channels and show you how it handles real conversations.
                </p>

                <motion.div
                    initial={{ opacity: 0, y: 20, filter: "blur(10px)" }}
                    whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: 0.2 }}
                    className="mt-8 flex flex-col items-center gap-3"
                >
                    <Button type="button" className="h-10 px-6 md:h-12" onClick={scrollToForm}>
                        Get early access
                    </Button>
                    <span className="font-mono text-xs text-muted-foreground uppercase">
                        Early access spots are limited.
                    </span>
                </motion.div>
            </div>
        </section>
    )
}

export default Cta
