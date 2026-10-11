"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { IconMail, IconUser } from "@tabler/icons-react"
import { useState } from "react"
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input"
import "react-phone-number-input/style.css"

const iconClass =
    "pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground"

const fieldClass =
    "h-12 w-full bg-muted border-transparent pl-10 text-sm tracking-tight"

type FormState = {
    firstName: string
    lastName: string
    email: string
    phone: string
    message: string
}

type FieldErrors = Partial<Record<keyof FormState, string>>

const initialState: FormState = {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    message: "",
}

const FIELD_ORDER: (keyof FormState)[] = [
    "firstName",
    "lastName",
    "email",
    "phone",
    "message",
]

const FIELD_IDS: Record<keyof FormState, string> = {
    firstName: "contact-first-name",
    lastName: "contact-last-name",
    email: "contact-email",
    phone: "contact-phone",
    message: "contact-message",
}

const validate = (form: FormState): FieldErrors => {
    const errors: FieldErrors = {}

    if (!form.firstName.trim()) errors.firstName = "First name is required."
    if (!form.lastName.trim()) errors.lastName = "Last name is required."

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

    if (!form.message.trim()) {
        errors.message = "Message is required."
    }

    return errors
}

const FieldError = ({ id, message }: { id: string; message?: string }) =>
    message ? (
        <p id={id} className="mt-1.5 text-xs tracking-tight text-destructive">
            {message}
        </p>
    ) : null

export const ContactForm = () => {
    const [form, setForm] = useState<FormState>(initialState)
    const [errors, setErrors] = useState<FieldErrors>({})
    const [sent, setSent] = useState(false)
    const [isSending, setIsSending] = useState(false)
    const [submitError, setSubmitError] = useState<string | null>(null)

    const update = (key: keyof FormState, value: string) => {
        setForm((current) => ({ ...current, [key]: value }))
        if (errors[key] || submitError) {
            setErrors((current) => ({ ...current, [key]: undefined }))
            if (submitError) setSubmitError(null)
        }
    }

    const errorProps = (key: keyof FormState) =>
        errors[key]
            ? { "aria-invalid": true, "aria-describedby": `${FIELD_IDS[key]}-error` }
            : {}

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault()
        const nextErrors = validate(form)
        setErrors(nextErrors)

        const firstInvalid = FIELD_ORDER.find((key) => nextErrors[key])
        if (firstInvalid) {
            document.getElementById(FIELD_IDS[firstInvalid])?.focus()
            return
        }

        setIsSending(true)
        setSubmitError(null)
        try {
            const response = await fetch("/api/contact", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
            })
            if (!response.ok) {
                const result = (await response.json().catch(() => null)) as { error?: string } | null
                setSubmitError(result?.error ?? "We couldn't send your message. Please try again.")
                return
            }
            setSent(true)
        } catch {
            setSubmitError("We couldn't send your message. Please try again.")
        } finally {
            setIsSending(false)
        }
    }

    if (sent) {
        return (
            <div className="py-6 text-center">
                <p className="text-base tracking-tight">Thanks, we got your message.</p>
                <p className="mt-2 text-sm tracking-tight text-muted-foreground">
                    We&apos;ll be in touch shortly.
                </p>
            </div>
        )
    }

    return (
        <form noValidate onSubmit={handleSubmit} className="flex w-full flex-col gap-3">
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
                            onChange={(event) => update("firstName", event.target.value)}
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
                            onChange={(event) => update("lastName", event.target.value)}
                            maxLength={80}
                            {...errorProps("lastName")}
                        />
                    </div>
                    <FieldError id={`${FIELD_IDS.lastName}-error`} message={errors.lastName} />
                </div>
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
                        onChange={(event) => update("email", event.target.value)}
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
                    international
                    defaultCountry="GH"
                    countryCallingCodeEditable={false}
                    autoComplete="tel"
                    placeholder="Phone number"
                    value={form.phone}
                    onChange={(value) => update("phone", value ?? "")}
                    className={cn("lead-phone-input", errors.phone && "lead-phone-input-invalid")}
                    {...errorProps("phone")}
                />
                <FieldError id={`${FIELD_IDS.phone}-error`} message={errors.phone} />
            </div>

            <div>
                <Textarea
                    id={FIELD_IDS.message}
                    name="message"
                    placeholder="Message"
                    value={form.message}
                    onChange={(event) => update("message", event.target.value)}
                    maxLength={1000}
                    className="min-h-28 bg-muted border-transparent px-3 py-3 text-sm tracking-tight"
                    {...errorProps("message")}
                />
                <FieldError id={`${FIELD_IDS.message}-error`} message={errors.message} />
            </div>

            <Button type="submit" className="mt-2 h-12 w-full" loading={isSending} disabled={isSending}>
                Send message
            </Button>
            {submitError && (
                <p role="alert" className="text-sm tracking-tight text-destructive">
                    {submitError}
                </p>
            )}
        </form>
    )
}
