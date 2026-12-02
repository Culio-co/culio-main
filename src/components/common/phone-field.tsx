import PhoneInput, { type Props } from "react-phone-number-input"
import type { InputHTMLAttributes, ReactNode } from "react"

import { stackedFieldClassName, stackedFieldInvalidClassName, stackedFieldLabelClassName } from "@/components/ui/stacked-input"
import { cn } from "@/lib/utils"

type PhoneFieldProps = Pick<
    Props<InputHTMLAttributes<HTMLInputElement>>,
    "id" | "value" | "onChange" | "aria-invalid" | "aria-describedby"
>

export function PhoneField(props: PhoneFieldProps) {
    return (
        <PhoneInput
            {...props}
            name="phone"
            defaultCountry="GH"
            addInternationalOption={false}
            limitMaxLength
            autoComplete="tel"
            placeholder="Phone number"
            className={cn(
                "flex h-12 w-full items-stretch border bg-muted transition-colors focus-within:bg-card",
                "[--PhoneInput-color--focus:var(--primary)]",
                "[--PhoneInputCountrySelectArrow-color:var(--muted-foreground)]",
                "[--PhoneInputCountrySelectArrow-opacity:0.8]",
                "[&_.PhoneInputCountry]:mr-0 [&_.PhoneInputCountry]:bg-edge [&_.PhoneInputCountry]:px-3",
                "[&_.PhoneInputCountryIcon]:h-4.5 [&_.PhoneInputCountryIcon]:w-6",
                "[&_.PhoneInputCountryIcon]:bg-transparent [&_.PhoneInputCountryIcon]:shadow-none",
                props["aria-invalid"]
                    ? "border-destructive ring-1 ring-destructive/20"
                    : "border-transparent focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/50",
            )}
            numberInputProps={{
                className:
                    "h-full border-0 bg-transparent px-3 text-sm tracking-[-0.01em] text-foreground caret-primary outline-none placeholder:text-muted-foreground",
            }}
        />
    )
}

/** PhoneField in the stacked style of the auth and onboarding fields: label above, flag and number below. */
export function StackedPhoneField({ label, ...props }: PhoneFieldProps & { label: ReactNode }) {
    return (
        <div
            className={cn(
                stackedFieldClassName,
                "has-[input:not(:placeholder-shown)]:border-primary/40 has-[input:not(:placeholder-shown)]:bg-(--field-fill)",
                stackedFieldInvalidClassName,
            )}
        >
            <label htmlFor={props.id} className={stackedFieldLabelClassName}>{label}</label>
            <PhoneInput
                {...props}
                name="phone"
                defaultCountry="GH"
                addInternationalOption={false}
                limitMaxLength
                autoComplete="tel"
                placeholder="Your number"
                className={cn(
                    "flex items-center gap-2 pt-0.5 text-sm",
                    "[--PhoneInput-color--focus:var(--primary)]",
                    "[--PhoneInputCountrySelectArrow-color:var(--muted-foreground)]",
                    "[--PhoneInputCountrySelectArrow-opacity:0.8]",
                    "[&_.PhoneInputCountry]:mr-0",
                    "[&_.PhoneInputCountryIcon]:h-3.5 [&_.PhoneInputCountryIcon]:w-5 [&_.PhoneInputCountryIcon]:overflow-hidden",
                    "[&_.PhoneInputCountryIcon]:rounded-xs [&_.PhoneInputCountryIcon]:bg-transparent [&_.PhoneInputCountryIcon]:shadow-none",
                )}
                numberInputProps={{
                    className:
                        "min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-foreground caret-primary outline-none placeholder:text-muted-foreground",
                }}
            />
        </div>
    )
}
