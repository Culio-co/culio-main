import { IconChevronDown } from "@tabler/icons-react"
import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/lib/utils"
import AgentWorkspace from "./agent-workspace"
import type { AgentConfiguration, Business } from "./workspace-preview-store"

function PreviewBar({ className }: { className: string }) {
    return (
        <div
            className={cn(
                "relative h-3.5 overflow-hidden rounded-full bg-muted",
                "after:absolute after:inset-0 motion-safe:after:animate-shimmer motion-reduce:after:hidden",
                "after:bg-linear-100 after:from-transparent after:from-15%",
                "after:via-card/85 after:to-transparent after:to-85%",
                className,
            )}
        />
    )
}

export default function DashboardPreview({
    userId,
    businessName,
    name,
    agent,
    business,
    departing,
    ready,
}: {
    userId: string
    businessName: string
    name: string
    agent: AgentConfiguration | null
    departing: boolean
    ready: boolean
    business: Business
}) {
    const displayName = businessName.trim() || "Acme Inc."
    const reduceMotion = useReducedMotion()
    return (
        <motion.div
            layout
            initial={false}
            aria-hidden={agent ? undefined : true}
            aria-label={agent ? "Agent conversation" : undefined}
            role={agent ? "region" : undefined}
            animate={{
                x: departing ? "110%" : "0%",
                opacity: departing ? 0 : agent ? 1 : 0.65,
            }}
            transition={{
                layout: { duration: reduceMotion ? 0 : 1.5, ease: [0.45, 0, 0.2, 1] },
                x: { duration: reduceMotion ? 0 : agent ? 1.5 : 0.85, ease: [0.45, 0, 0.2, 1] },
                opacity: { duration: reduceMotion ? 0 : agent ? 1.1 : 0.65 },
            }}
            className={cn(
                "fixed overflow-hidden rounded-[20px] border border-input bg-card",
                agent
                    ? [
                          "inset-x-3 top-18 bottom-3 z-20 mx-auto flex max-w-280",
                          "shadow-[0_12px_60px] shadow-foreground/4 sm:inset-x-6 sm:top-20 sm:bottom-6",
                      ]
                    : "pointer-events-none top-[13.1%] right-[-6%] bottom-[6.5%] left-[49.7%] hidden sm:flex",
            )}
        >
            {agent ? (
                <motion.div
                    initial={reduceMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{
                        delay: reduceMotion ? 0 : 0.65,
                        duration: reduceMotion ? 0 : 0.75,
                    }}
                    className="flex min-h-0 w-full"
                >
                    <AgentWorkspace
                        userId={userId}
                        agent={agent}
                        business={business}
                        ready={ready}
                    />
                </motion.div>
            ) : (
                <>
                    <div
                        className="flex w-[29%] max-w-[230px] shrink-0 flex-col border-r border-muted bg-surface px-5 py-6
                                   lg:px-6"
                    >
                        <div className="flex items-center justify-between gap-4 text-[13px] font-medium text-foreground">
                            <span className="truncate">
                                {Array.from(displayName).map((letter, index) => (
                                    <motion.span
                                        key={index + letter}
                                        initial={
                                            reduceMotion || !businessName.trim()
                                                ? false
                                                : { opacity: 0, filter: "blur(4px)" }
                                        }
                                        animate={{ opacity: 1, filter: "blur(0px)" }}
                                        transition={{ duration: 0.28, ease: "easeOut" }}
                                        className="inline-block whitespace-pre"
                                    >
                                        {letter}
                                    </motion.span>
                                ))}
                            </span>
                            <IconChevronDown
                                size={14}
                                className="shrink-0 text-muted-foreground"
                            />
                        </div>
                        <div className="mt-10 space-y-3">
                            {["w-[40%]", "w-[60%]", "w-[48%]", "w-[43%]"].map((width) => (
                                <PreviewBar key={width} className={width} />
                            ))}
                        </div>
                        <div className="my-5 border-t border-input" />
                        <div className="space-y-3">
                            {["w-[50%]", "w-[44%]", "w-[60%]", "w-[30%]"].map((width) => (
                                <PreviewBar key={width} className={width} />
                            ))}
                        </div>
                        <div className="mt-auto border-t border-input pt-4">
                            <PreviewBar className="w-[45%]" />
                        </div>
                    </div>
                    <div className="flex-1 px-7 py-6">
                        <p className="text-xs text-muted-foreground">
                            Hello, {name.split(" ")[0] || "John Doe"}
                        </p>
                        <PreviewBar className="mt-2 mb-6 h-2 w-full" />
                        <div className="h-[40%] rounded-xl border-[3px] border-muted bg-card" />
                        <div className="mt-3 h-[40%] rounded-xl border border-muted bg-card" />
                    </div>
                    <div
                        className="pointer-events-none absolute inset-0 bg-linear-105 from-transparent from-10% via-card/35
                                   via-45% to-card to-92%"
                    />
                </>
            )}
        </motion.div>
    )
}
