"use client"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import {
    IconBuildingStore,
    IconMail,
    IconUser,
} from "@tabler/icons-react"
import Link from "next/link"
import { useState } from "react"
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input"
import "react-phone-number-input/style.css"

export interface LeadSubmission {
    firstName: string
    email: string
}

interface LeadFormProps {
    onSuccess: (lead: LeadSubmission) => void
    className?: string
}

const iconClass =
    "pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"

const fieldClass =
    "h-12 w-full bg-muted border-transparent pl-10 text-sm tracking-tight"

const BUSINESS_CATEGORIES = [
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
] as const

type FormState = {
    firstName: string
    lastName: string
    company: string
    category: string
    email: string
    phone: string
    consent: boolean
}

type FieldErrors = Partial<Record<keyof FormState, string>>

const initialState: FormState = {
    firstName: "",
    lastName: "",
    company: "",
    category: "",
    email: "",
    phone: "",
    consent: false,
}

// Order matches the form so focus lands on the first invalid field
const FIELD_ORDER: (keyof FormState)[] = [
    "firstName",
    "lastName",
    "company",
    "category",
    "email",
    "phone",
    "consent",
]

const FIELD_IDS: Record<keyof FormState, string> = {
    firstName: "lead-first-name",
    lastName: "lead-last-name",
    company: "lead-company",
    category: "lead-category",
    email: "lead-email",
    phone: "lead-phone",
    consent: "lead-consent",
}

const validate = (form: FormState): FieldErrors => {
    const errors: FieldErrors = {}

    if (!form.firstName.trim()) errors.firstName = "First name is required."
    if (!form.lastName.trim()) errors.lastName = "Last name is required."
    if (!form.company.trim()) errors.company = "Business name is required."

    if (!form.email.trim()) {
        errors.email = "Email is required."
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        errors.email = "Please enter a valid email address."
    }

    if (!form.phone) {
        errors.phone = "Phone number is required."
    } else if (!isValidPhoneNumber(form.phone)) {
        errors.phone = "Please enter a valid phone number."
    }

    if (!form.consent) {
        errors.consent = "Please accept the privacy policy to continue."
    }

    return errors
}

const FieldError = ({ id, message }: { id: string; message?: string }) =>
    message ? (
        <p id={id} className="mt-1.5 text-xs text-destructive tracking-tight">
            {message}
        </p>
    ) : null

export const LeadForm = ({ onSuccess, className }: LeadFormProps) => {
    const [form, setForm] = useState<FormState>(initialState)
    const [errors, setErrors] = useState<FieldErrors>({})
    const [submitError, setSubmitError] = useState<string | null>(null)
    const [isLoading, setIsLoading] = useState(false)

    const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }))
        if (errors[key]) {
            setErrors((prev) => {
                const next = { ...prev }
                delete next[key]
                return next
            })
        }
        if (submitError) setSubmitError(null)
    }

    const errorProps = (key: keyof FormState) =>
        errors[key]
            ? { "aria-invalid": true, "aria-describedby": `${FIELD_IDS[key]}-error` }
            : {}

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        const nextErrors = validate(form)
        setErrors(nextErrors)

        const firstInvalid = FIELD_ORDER.find((key) => nextErrors[key])
        if (firstInvalid) {
            document.getElementById(FIELD_IDS[firstInvalid])?.focus()
            return
        }

        setIsLoading(true)
        setSubmitError(null)
        try {
            const response = await fetch("/api/leads", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    firstName: form.firstName,
                    lastName: form.lastName,
                    company: form.company,
                    category: form.category,
                    email: form.email,
                    phone: form.phone,
                    consent: form.consent,
                }),
            })
            if (!response.ok) {
                const result = (await response.json().catch(() => null)) as { error?: string } | null
                setSubmitError(result?.error ?? "Something went wrong. Please try again.")
                return
            }
            onSuccess({ firstName: form.firstName.trim(), email: form.email.trim() })
            setForm(initialState)
            setErrors({})
        } catch {
            setSubmitError("Something went wrong. Please try again.")
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <form
            onSubmit={handleSubmit}
            noValidate
            className={cn("flex w-full flex-col gap-3", className)}
        >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                    <div className="relative">
                        <IconUser className={iconClass} />
                        <Input
                            id={FIELD_IDS.firstName}
                            name="firstName"
                            autoComplete="given-name"
                            placeholder="First name"
                            className={fieldClass}
                            value={form.firstName}
                            onChange={(e) => update("firstName", e.target.value)}
                            maxLength={80}
                            {...errorProps("firstName")}
                        />
                    </div>
                    <FieldError id={`${FIELD_IDS.firstName}-error`} message={errors.firstName} />
                </div>
                <div>
                    <div className="relative">
                        <IconUser className={iconClass} />
                        <Input
                            id={FIELD_IDS.lastName}
                            name="lastName"
                            autoComplete="family-name"
                            placeholder="Last name"
                            className={fieldClass}
                            value={form.lastName}
                            onChange={(e) => update("lastName", e.target.value)}
                            maxLength={80}
                            {...errorProps("lastName")}
                        />
                    </div>
                    <FieldError id={`${FIELD_IDS.lastName}-error`} message={errors.lastName} />
                </div>
            </div>

            <div>
                <div className="relative">
                    <IconBuildingStore className={iconClass} />
                    <Input
                        id={FIELD_IDS.company}
                        name="company"
                        autoComplete="organization"
                        placeholder="Business Name"
                        className={fieldClass}
                        value={form.company}
                        onChange={(e) => update("company", e.target.value)}
                        maxLength={120}
                        {...errorProps("company")}
                    />
                </div>
                <FieldError id={`${FIELD_IDS.company}-error`} message={errors.company} />
            </div>

            <div>
                <Select
                    modal={false}
                    value={form.category || null}
                    onValueChange={(value) => update("category", value ?? "")}
                >
                    <SelectTrigger
                        id={FIELD_IDS.category}
                        className="h-12 w-full cursor-pointer border-transparent bg-muted px-3 font-sans text-sm tracking-tight data-[size=default]:h-12"
                        {...errorProps("category")}
                    >
                        <SelectValue placeholder="Business Category" />
                    </SelectTrigger>
                    <SelectContent
                        align="start"
                        alignItemWithTrigger={false}
                        data-lenis-prevent=""
                        className="max-h-[252px]! overflow-y-auto overscroll-contain"
                        style={{ maxHeight: 252, overflowY: "auto" }}
                    >
                        {BUSINESS_CATEGORIES.map((category) => (
                            <SelectItem key={category} value={category} className="text-sm">
                                {category}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <FieldError id={`${FIELD_IDS.category}-error`} message={errors.category} />
            </div>

            <div>
                <div className="relative">
                    <IconMail className={iconClass} />
                    <Input
                        id={FIELD_IDS.email}
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="Email"
                        className={fieldClass}
                        value={form.email}
                        onChange={(e) => update("email", e.target.value)}
                        maxLength={254}
                        {...errorProps("email")}
                    />
                </div>
                <FieldError id={`${FIELD_IDS.email}-error`} message={errors.email} />
            </div>

            <div>
                <PhoneInput
                    id={FIELD_IDS.phone}
                    name="phone"
                    defaultCountry="GH"
                    addInternationalOption={false}
                    limitMaxLength
                    autoComplete="tel"
                    placeholder="Phone number"
                    value={form.phone}
                    onChange={(value) => update("phone", value ?? "")}
                    className={cn("lead-phone-input", errors.phone && "lead-phone-input-invalid")}
                    {...errorProps("phone")}
                />
                <FieldError id={`${FIELD_IDS.phone}-error`} message={errors.phone} />
            </div>

            <div className="pt-1">
                <div className="flex items-start gap-2.5">
                    <Checkbox
                        id={FIELD_IDS.consent}
                        className="mt-0.5"
                        checked={form.consent}
                        onCheckedChange={(checked) => update("consent", checked === true)}
                        {...errorProps("consent")}
                    />
                    <label
                        htmlFor={FIELD_IDS.consent}
                        className={cn(
                            "cursor-pointer text-xs tracking-tight",
                            errors.consent ? "text-destructive" : "text-muted-foreground"
                        )}
                    >
                        I agree to be contacted by Culio by email, phone and WhatsApp, and I accept
                        the{" "}
                        <Link
                            href="/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline underline-offset-4"
                        >
                            privacy policy
                        </Link>
                        .
                    </label>
                </div>
                <FieldError id={`${FIELD_IDS.consent}-error`} message={errors.consent} />
            </div>

            {submitError && (
                <p role="alert" className="text-sm text-destructive tracking-tight">
                    {submitError}
                </p>
            )}

            <Button type="submit" className="h-12 w-full" loading={isLoading}>
                Get early access
            </Button>
        </form>
    )
}
