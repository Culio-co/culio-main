import { NextResponse } from "next/server"

const PRIMARY_RECIPIENT = "jojoduke@bhytesoftware.com"
const COPY_RECIPIENT = "abiola@bhytesoftware.com"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const E164_REGEX = /^\+[1-9]\d{6,14}$/

type ContactBody = {
    firstName?: unknown
    lastName?: unknown
    email?: unknown
    phone?: unknown
    message?: unknown
}

export async function POST(request: Request) {
    let body: ContactBody
    try {
        body = (await request.json()) as ContactBody
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 })
    }

    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : ""
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : ""
    const email = typeof body.email === "string" ? body.email.trim() : ""
    const phone = typeof body.phone === "string" ? body.phone.replace(/\s+/g, "") : ""
    const message = typeof body.message === "string" ? body.message.trim() : ""

    if (
        !firstName ||
        !lastName ||
        firstName.length > 80 ||
        lastName.length > 80 ||
        !EMAIL_REGEX.test(email) ||
        email.length > 254 ||
        !E164_REGEX.test(phone) ||
        !message ||
        message.length > 1000
    ) {
        return NextResponse.json({ error: "Please check the form and try again." }, { status: 400 })
    }

    try {
        const response = await fetch(`https://formsubmit.co/ajax/${PRIMARY_RECIPIENT}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                Origin: "https://culio.co",
                Referer: "https://culio.co/contact",
            },
            body: JSON.stringify({
                name: `${firstName} ${lastName}`,
                email,
                phone,
                message,
                _subject: `Culio contact from ${firstName} ${lastName}`,
                _cc: COPY_RECIPIENT,
                _replyto: email,
                _template: "table",
                _captcha: "false",
            }),
        })

        const result = (await response.json().catch(() => null)) as { success?: string; message?: string } | null
        if (!response.ok || result?.success !== "true") {
            console.error("Contact email was not accepted:", result?.message ?? response.status)
            return NextResponse.json(
                { error: "We couldn't send your message. Please try again." },
                { status: 502 }
            )
        }
    } catch {
        return NextResponse.json(
            { error: "We couldn't send your message. Please try again." },
            { status: 502 }
        )
    }

    return NextResponse.json({ ok: true })
}
