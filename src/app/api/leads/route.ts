import { NextResponse } from "next/server"
import { parsePhoneNumberFromString } from "libphonenumber-js"
import { sendLeadAlert } from "@/lib/lead-alert"

const BUSINESS_CATEGORIES = new Set([
    "Hair/Nail Salon",
    "Med Spa",
    "Barbershop",
    "Dental Clinic",
    "Health Clinic",
    "Car Dealership",
    "Mechanics/Auto repair shop",
    "Plumber",
    "Electrician",
    "AC Technician",
    "Cafes & Restaurants",
    "Media or Entertainment Business",
    "Pharmacy",
    "School/Education Institution",
    "Other",
])

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type LeadBody = {
    firstName?: unknown
    lastName?: unknown
    company?: unknown
    category?: unknown
    email?: unknown
    phone?: unknown
    consent?: unknown
}

export async function POST(request: Request) {
    let body: LeadBody
    try {
        body = (await request.json()) as LeadBody
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 })
    }

    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : ""
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : ""
    const company = typeof body.company === "string" ? body.company.trim() : ""
    const category = typeof body.category === "string" ? body.category.trim() : ""
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
    const rawPhone = typeof body.phone === "string" ? body.phone.replace(/\s+/g, "") : ""
    const parsedPhone = parsePhoneNumberFromString(rawPhone)
    const phone = parsedPhone?.isValid() ? parsedPhone.number : ""

    if (
        !firstName ||
        !lastName ||
        !company ||
        firstName.length > 80 ||
        lastName.length > 80 ||
        company.length > 120 ||
        (category && !BUSINESS_CATEGORIES.has(category)) ||
        !EMAIL_REGEX.test(email) ||
        email.length > 254 ||
        !phone ||
        body.consent !== true
    ) {
        return NextResponse.json({ error: "Please check the form and try again." }, { status: 400 })
    }

    const token = process.env.HUBSPOT_ACCESS_TOKEN
    if (!token) {
        console.error("HUBSPOT_ACCESS_TOKEN is not set")
        return NextResponse.json(
            { error: "We couldn't save your details. Please try again." },
            { status: 502 }
        )
    }

    const properties: Record<string, string> = {
        email,
        firstname: firstName,
        lastname: lastName,
        phone,
        company,
    }
    if (category) properties.business_category = category

    try {
        const response = await fetch("https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                inputs: [{ id: email, idProperty: "email", properties }],
            }),
        })

        const result = (await response.json().catch(() => null)) as {
            status?: string
            message?: string
            results?: unknown[]
        } | null

        if (!response.ok || !result?.results?.length) {
            console.error("HubSpot contact was not saved:", result?.message ?? response.status)
            return NextResponse.json(
                { error: "We couldn't save your details. Please try again." },
                { status: 502 }
            )
        }
    } catch (error) {
        console.error("HubSpot contact request failed:", error instanceof Error ? error.message : "unknown")
        return NextResponse.json(
            { error: "We couldn't save your details. Please try again." },
            { status: 502 }
        )
    }

    await sendLeadAlert({ firstName, lastName, company, category, phone })

    return NextResponse.json({ ok: true })
}
