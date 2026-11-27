import PhoneInput, { type Props } from "react-phone-number-input"
import type { InputHTMLAttributes } from "react"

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
