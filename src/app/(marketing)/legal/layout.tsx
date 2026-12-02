import { GetStarted } from "@/sections/get-started"

/** Every /legal page ends with the Get started section, just above the footer. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            {children}
            <GetStarted />
        </>
    )
}
