import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogClose, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import Link from "next/link"
import { Badge } from "../ui/badge"
import Image from "next/image"

interface SuccessDialogProps {
    isOpen: boolean
    setIsOpen: (open: boolean) => void
}

export const SuccessDialog = ({ isOpen, setIsOpen }: SuccessDialogProps) => {
    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogContent
                showCloseButton={false}
                className="sm:max-w-sm"
                bodyClassName="p-0"
                footer={
                    <DialogFooter className="grid grid-cols-1 sm:grid-cols-[1fr_2fr]">
                        <DialogClose render={
                            <Button variant="outline">Close</Button>
                        } />
                        <Link
                            className="w-full"
                            href="/roadmap"
                        >
                            <Button className="w-full">
                                Follow our roadmap
                            </Button>
                        </Link>
                    </DialogFooter>
                }
            >
                <DialogTitle className="sr-only">You’re on the list!</DialogTitle>
                <div className="flex flex-col items-center px-6 pb-6 text-center">
                    <div className="relative size-16 md:size-18 mb-4 mt-6">
                        <Image fill src="/assets/culio-logo-icon.svg" alt="Culio logo icon" className=" object-contain object-center animate-[spin_8s_linear_infinite]" />
                    </div>

                    <Badge><aside className=" size-2 md:size-2.5 aspect-square bg-primary mr-1" />You&apos;re on the list!</Badge>

                    <p className="mt-4 text-base tracking-tight text-foreground text-balance">
                        We&apos;re currently onboarding a small number of businesses.
                    </p>
                    <p className="mt-2 text-sm md:text-base text-muted-foreground tracking-tight text-balance">
                        We&apos;ll be in touch shortly to see if Culio is a good fit for your business.
                    </p>
                </div>
            </DialogContent>
        </Dialog>
    )
}
