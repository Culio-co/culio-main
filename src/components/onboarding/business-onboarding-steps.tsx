import { Select } from "@base-ui/react/select"
import { IconMinus, IconPlus, IconWorld } from "@tabler/icons-react"
import mobileExamples from "libphonenumber-js/examples.mobile.json"
import { getExampleNumber, type CountryCode } from "libphonenumber-js/min"
import Link from "next/link"
import { useRef, type FormEventHandler, type ReactNode } from "react"
import flags from "react-phone-number-input/flags"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import BusinessCategoryPicker from "./business-category-picker"
import { BusinessField, BusinessSelectItem, BusinessSelectOptions, BusinessSelectTrigger } from "./business-fields"
import { countries, phoneCountries, socialProfileField, socialProfiles, type PhoneCountry } from "./business-onboarding-data"

const branchCounts = [1, 2, 3, 4, 5]
const fixedMenuPlacement = { side: "none", align: "shift" } as const

const businessCategories = [
    "Beauty, grooming, and wellness",
    "Restaurant, cafe, or bar",
    "Home services",
    "Education or training",
    "Retail",
    "Fitness",
    "Healthcare-adjacent services",
    "Events and creative services",
    "Professional services",
    "HVAC",
    "Roofing",
    "Real Estate",
    "Other",
]

type StepFormProps = {
    onSubmit: FormEventHandler<HTMLFormElement>
    pending: boolean
    error: string
    canContinue?: boolean
    sessionExpired?: boolean
}

function StepForm({
    children,
    onSubmit,
    pending,
    error,
    canContinue = true,
    sessionExpired,
}: StepFormProps & { children: ReactNode }) {
    return (
        <form onSubmit={onSubmit} className="mt-6">
            {children}
            <Button type="submit" loading={pending} disabled={!canContinue} className="mt-6 w-full">
                Continue
            </Button>
            {error && (
                <p role="alert" className="mt-3 text-sm text-destructive">
                    {error}
                    {sessionExpired && (
                        <>
                            {" "}
                            <Link href="/sign-in" className="font-medium underline">
                                Sign in
                            </Link>
                        </>
                    )}
                </p>
            )}
        </form>
    )
}

function BranchCountField({ value, onChange, disabled }: {
    value: number
    onChange: (value: number) => void
    disabled: boolean
}) {
    const inputRef = useRef<HTMLInputElement>(null)

    function step(direction: "up" | "down") {
        const input = inputRef.current
        if (!input) return
        if (direction === "up") input.stepUp()
        else input.stepDown()
        onChange(input.valueAsNumber)
    }

    return (
        <BusinessField
            ref={inputRef}
            label="Number of locations"
            name="branches"
            type="number"
            inputMode="numeric"
            required
            disabled={disabled}
            min={1}
            max={Number.MAX_SAFE_INTEGER}
            step={1}
            placeholder="Enter exact number"
            value={value || ""}
            onChange={event => onChange(Number(event.target.value))}
            className="[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            action={
                <div role="group" aria-label="Adjust number of locations" className="-me-1.75 flex h-5 shrink-0 items-center">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="justify-end border-0 hover:bg-transparent dark:hover:bg-transparent"
                        aria-label="Decrease number of locations"
                        disabled={disabled || value <= 1}
                        onClick={() => step("down")}
                    >
                        <IconMinus aria-hidden="true" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="border-0 hover:bg-transparent dark:hover:bg-transparent"
                        aria-label="Increase number of locations"
                        disabled={disabled || value >= Number.MAX_SAFE_INTEGER}
                        onClick={() => step("up")}
                    >
                        <IconPlus aria-hidden="true" />
                    </Button>
                </div>
            }
        />
    )
}

export function BusinessDetailsStep({
    businessName,
    branches,
    customBranches,
    country,
    city,
    onBusinessNameChange,
    onBranchChoice,
    onBranchesChange,
    onCountryChange,
    onCityChange,
    ...form
}: StepFormProps & {
    businessName: string
    branches: number
    customBranches: boolean
    country: string
    city: string
    onBusinessNameChange: (value: string) => void
    onBranchChoice: (value: number | "custom" | null) => void
    onBranchesChange: (value: number) => void
    onCountryChange: (value: string | null) => void
    onCityChange: (value: string) => void
}) {
    return (
        <StepForm {...form}>
            <fieldset disabled={form.pending} className="space-y-2.5">
                <BusinessField
                    label="Business Name"
                    name="businessName"
                    required
                    maxLength={120}
                    autoComplete="organization"
                    placeholder="Acme Inc."
                    value={businessName}
                    onChange={event => onBusinessNameChange(event.target.value)}
                />
                <Select.Root<number | "custom">
                    name="branchChoice"
                    value={customBranches ? "custom" : branches}
                    disabled={form.pending}
                    onValueChange={onBranchChoice}
                >
                    <BusinessSelectTrigger label="Branches/Locations">
                        <Select.Value>{customBranches ? "Enter another number…" : branches}</Select.Value>
                    </BusinessSelectTrigger>
                    <BusinessSelectOptions
                        collisionAvoidance={{ side: "flip", align: "shift" }}
                        className="md:max-h-(--available-height)"
                    >
                        {branchCounts.map(count => (
                            <BusinessSelectItem key={count} value={count}>{count}</BusinessSelectItem>
                        ))}
                        <Select.Separator className="my-1 border-t border-border" />
                        <BusinessSelectItem value="custom">
                            Enter another number…
                        </BusinessSelectItem>
                    </BusinessSelectOptions>
                </Select.Root>
                {customBranches && (
                    <BranchCountField value={branches} onChange={onBranchesChange} disabled={form.pending} />
                )}
                <div className="grid grid-cols-2 gap-2">
                    <Select.Root<string>
                        name="country"
                        required
                        autoComplete="country"
                        value={country || null}
                        disabled={form.pending}
                        onValueChange={onCountryChange}
                    >
                        <BusinessSelectTrigger label="Country">
                            <Select.Value className={cn("min-w-0 truncate", !country && "text-muted-foreground")}>
                                {countries.find(item => item.code === country)?.name ?? "Select country"}
                            </Select.Value>
                        </BusinessSelectTrigger>
                        <BusinessSelectOptions
                            collisionAvoidance={fixedMenuPlacement}
                            data-slot="select-content"
                            className="w-[max(var(--anchor-width),13rem)]"
                        >
                            {countries.map(item => (
                                <BusinessSelectItem key={item.code} value={item.code} title={item.name}>
                                    {item.name}
                                </BusinessSelectItem>
                            ))}
                        </BusinessSelectOptions>
                    </Select.Root>
                    <BusinessField
                        label="City"
                        name="city"
                        required
                        maxLength={100}
                        autoComplete="address-level2"
                        placeholder="Enter city"
                        value={city}
                        onChange={event => onCityChange(event.target.value)}
                    />
                </div>
            </fieldset>
        </StepForm>
    )
}

function PhoneCountryFlag({ country }: { country?: CountryCode }) {
    const Flag = country && flags[country]
    if (!Flag) return <IconWorld className="size-4" aria-hidden="true" />

    return (
        <span aria-hidden="true" className="h-4 w-5 shrink-0 overflow-hidden rounded-sm [&>svg]:block [&>svg]:size-full">
            <Flag title="" />
        </span>
    )
}

function BusinessPhoneField({
    pending,
    businessCountry,
    phoneCountry,
    localNumber,
    error,
    onCountryChange,
    onChange,
}: {
    pending: boolean
    businessCountry: string
    phoneCountry?: PhoneCountry
    localNumber: string
    error: string
    onCountryChange: (value: CountryCode | null) => void
    onChange: (value: string) => void
}) {
    const fieldRef = useRef<HTMLDivElement>(null)
    const callingCode = phoneCountry ? `+${phoneCountry.callingCode}` : ""
    const example = phoneCountry && getExampleNumber(phoneCountry.code, mobileExamples)
    // The calling code is already displayed beside the input.
    const placeholder = example?.formatInternational().slice(callingCode.length + 1) ?? "Enter phone number"
    const description = [callingCode && "business-phone-code", error && "business-phone-error"]
        .filter(Boolean)
        .join(" ")
    const countryPrefix = (
        <>
            <PhoneCountryFlag country={phoneCountry?.code} />
            {callingCode && <span id="business-phone-code" className="tabular-nums">{callingCode}</span>}
        </>
    )

    return (
        <div>
            <BusinessField
                containerRef={fieldRef}
                id="business-phone"
                name="businessPhone"
                label={<>Business Number <span aria-hidden="true" className="text-primary">*</span></>}
                type="tel"
                autoComplete="tel-national"
                aria-describedby={description || undefined}
                aria-invalid={Boolean(error)}
                required
                disabled={pending}
                placeholder={placeholder}
                value={localNumber}
                onChange={event => onChange(event.target.value)}
                leading={businessCountry ? (
                    <span className="flex shrink-0 items-center gap-2 text-muted-foreground">{countryPrefix}</span>
                ) : (
                    <Select.Root<CountryCode> value={phoneCountry?.code ?? null} onValueChange={onCountryChange} disabled={pending}>
                        <Select.Trigger
                            aria-label={phoneCountry ? `Phone country: ${phoneCountry.name} ${callingCode}` : "Select phone country"}
                            className="flex shrink-0 cursor-pointer items-center gap-2 rounded text-muted-foreground
                                       outline-none hover:text-foreground focus-visible:text-foreground"
                        >
                            {countryPrefix}
                        </Select.Trigger>
                        <BusinessSelectOptions anchor={fieldRef} data-slot="select-content">
                            {phoneCountries.map(item => (
                                <BusinessSelectItem
                                    key={item.code}
                                    value={item.code}
                                    leading={<PhoneCountryFlag country={item.code} />}
                                    trailing={<span className="shrink-0 text-muted-foreground">+{item.callingCode}</span>}
                                >
                                    {item.name}
                                </BusinessSelectItem>
                            ))}
                        </BusinessSelectOptions>
                    </Select.Root>
                )}
            />
            {error && <p id="business-phone-error" role="alert" className="mt-1.5 text-sm text-destructive">{error}</p>}
        </div>
    )
}

export function BusinessContactStep({
    country,
    phoneCountry,
    localNumber,
    phoneError,
    website,
    category,
    subcategory,
    onPhoneCountryChange,
    onPhoneChange,
    onWebsiteChange,
    onCategoryChange,
    ...form
}: StepFormProps & {
    country: string
    phoneCountry?: PhoneCountry
    localNumber: string
    phoneError: string
    website: string
    category: string
    subcategory: string
    onPhoneCountryChange: (country: CountryCode | null) => void
    onPhoneChange: (value: string) => void
    onWebsiteChange: (value: string) => void
    onCategoryChange: (category: string, subcategory: string) => void
}) {
    return (
        <StepForm {...form}>
            <div className="space-y-2">
                <BusinessPhoneField
                    pending={form.pending}
                    businessCountry={country}
                    phoneCountry={phoneCountry}
                    localNumber={localNumber}
                    error={phoneError}
                    onCountryChange={onPhoneCountryChange}
                    onChange={onPhoneChange}
                />
                <BusinessField
                    label="Business Website"
                    leading={<span className="shrink-0">https://</span>}
                    rowClassName="gap-0.5"
                    name="businessWebsite"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="example.com"
                    value={website}
                    onChange={event => onWebsiteChange(event.target.value)}
                />
            </div>
            <BusinessCategoryPicker
                categories={businessCategories}
                category={category}
                subcategory={subcategory}
                onChange={onCategoryChange}
            />
        </StepForm>
    )
}

export function BusinessSocialsStep({
    socials,
    onSocialChange,
    ...form
}: StepFormProps & {
    socials: Record<string, string>
    onSocialChange: (name: string, value: string) => void
}) {
    return (
        <StepForm {...form}>
            <fieldset className="space-y-2">
                <legend className="mb-3 text-sm font-medium">
                    Social profiles <span className="font-normal text-muted-foreground">(optional)</span>
                </legend>
                {socialProfiles.map(({ name, prefix }) => {
                    const field = socialProfileField(prefix, socials[name] ?? "")
                    return (
                        <BusinessField
                            key={name}
                            label={name}
                            name={name.toLowerCase()}
                            leading={field.prefix && <span className="shrink-0">{field.prefix}</span>}
                            rowClassName="flex-wrap gap-0.5"
                            className="min-w-16"
                            inputMode="url"
                            autoCapitalize="none"
                            spellCheck={false}
                            placeholder="yourbusiness"
                            value={field.value}
                            onChange={event => onSocialChange(name, event.target.value.replace(/^@/, ""))}
                        />
                    )
                })}
            </fieldset>
        </StepForm>
    )
}
