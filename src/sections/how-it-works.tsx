import { IconChevronRight } from "@tabler/icons-react"

const steps = [
    "Connect your channels",
    "Add business details and knowledge base",
    "Set how Culio replies",
]

const nav = [
    { label: "Inbox", active: true },
    { label: "Channels", active: false },
    { label: "Leads", active: false },
    { label: "Settings", active: false },
]

const threads = [
    { name: "Ama", business: "Hair salon", preview: "Can I book a full set for Saturday?", active: true },
    { name: "Efua", business: "Med spa", preview: "How much is a hydrafacial?", active: false },
    { name: "Abena", business: "Car dealership", preview: "Can I test drive the RAV4 tomorrow?", active: false },
]

const HowItWorks = () => {
    return (
        <section id="how-it-works" className="scroll-mt-28 px-2">
            <div className="screen-line-before screen-line-after relative mx-auto flex w-full flex-col border-x border-edge after:z-1 md:max-w-3xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl">
                <h2 id="how-it-works-heading" className="mx-auto mt-16 max-w-4xl scroll-mt-28 px-4 text-center text-[40px] leading-[1.05] tracking-tighter text-balance md:mt-24 lg:text-6xl xl:text-7xl">
                    One platform for all your customer communication
                </h2>

                <div className="mt-12 grid items-center gap-3 px-4 pb-16 md:mt-16 md:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)_minmax(0,0.95fr)] lg:pb-24">
                    <div className="flex flex-col gap-3">
                        {steps.map((step) => (
                            <div
                                key={step}
                                className="flex items-center justify-between border border-edge bg-muted px-4 py-5 text-sm tracking-tight"
                            >
                                <span>{step}</span>
                                <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
                            </div>
                        ))}
                    </div>

                    <div className="border border-edge bg-white shadow-sm">
                        <div className="border-b border-edge px-4 py-3 text-sm font-medium tracking-tight">
                            Culio
                        </div>
                        <div className="grid grid-cols-[7.5rem_1fr] sm:grid-cols-[9.5rem_1fr]">
                            <div className="flex flex-col gap-1 border-r border-edge p-2">
                                {nav.map((item) => (
                                    <div
                                        key={item.label}
                                        className={
                                            item.active
                                                ? "bg-primary px-2 py-1.5 text-xs font-medium text-primary-foreground"
                                                : "px-2 py-1.5 text-xs text-muted-foreground"
                                        }
                                    >
                                        {item.label}
                                    </div>
                                ))}
                            </div>
                            <div className="flex flex-col gap-1 p-2">
                                <div className="mb-1 border border-edge px-3 py-2 text-xs tracking-tight text-muted-foreground">
                                    + New conversation
                                </div>
                                {threads.map((thread) => (
                                    <div
                                        key={thread.name}
                                        className={
                                            thread.active
                                                ? "bg-muted px-3 py-2"
                                                : "px-3 py-2"
                                        }
                                    >
                                        <p className="text-xs font-medium tracking-tight">
                                            {thread.name}
                                            <span className="ml-2 font-normal text-muted-foreground">{thread.business}</span>
                                        </p>
                                        <p className="mt-0.5 truncate text-xs text-muted-foreground">{thread.preview}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="border border-edge bg-white shadow-sm">
                        <div className="flex items-center justify-between border-b border-edge px-4 py-3">
                            <div>
                                <p className="text-sm font-medium tracking-tight">Full set, Saturday</p>
                                <p className="text-xs text-muted-foreground">Ama · Hair salon</p>
                            </div>
                        </div>
                        <div className="flex flex-col gap-3 p-4">
                            <p className="max-w-[16rem] self-end bg-muted px-3 py-2 text-xs leading-relaxed tracking-tight">
                                Can I book a full set for Saturday?
                            </p>
                            <p className="max-w-[16rem] self-start bg-primary/10 px-3 py-2 text-xs leading-relaxed tracking-tight">
                                Yes. 11:00 is open. Should I book it?
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}

export default HowItWorks
