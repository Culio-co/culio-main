import { ContactForm } from "@/components/common/contact-form"
import { Badge } from "@/components/ui/badge"
import { BorderBeam } from "@/components/ui/border-beam"

const Contact = () => {
    return (
        <section className="flex min-h-[calc(100vh-96px)] flex-col px-2 md:min-h-[calc(100vh-112px)]">
            <div className="screen-line-before screen-line-after relative mx-auto flex w-full flex-1 flex-col items-center border-x border-dashed border-edge px-4 py-16 after:z-1 md:max-w-3xl md:px-8 md:py-20 lg:max-w-5xl xl:max-w-6xl 2xl:max-w-292 3xl:max-w-312">
                <Badge className="relative overflow-hidden border-dashed">
                    <BorderBeam
                        size={40}
                        initialOffset={20}
                        className="from-transparent via-primary to-transparent"
                    />
                    <aside className="mr-1 aspect-square size-2 bg-primary md:size-2.5" />
                    Contact
                </Badge>

                <h1 className="mt-4 max-w-xl text-center text-[40px] leading-[1.1] tracking-tighter text-balance lg:text-5xl xl:text-6xl">
                    Contact us
                </h1>
                <p className="mt-4 max-w-prose text-center text-sm tracking-tight text-balance text-muted-foreground lg:text-base">
                    Tell us about your business and we&apos;ll be in touch.
                </p>

                <div className="mt-8 w-full max-w-lg border border-dashed border-edge bg-background p-5 shadow-sm md:p-8">
                    <ContactForm />
                </div>
            </div>
        </section>
    )
}

export default Contact
