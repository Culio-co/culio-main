"use client"

import Image from "next/image"
import Link from "next/link"
import { marketingHref } from "@/lib/site-urls"
import { useEffect, useState, type FormEvent } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useRouter, useSearchParams } from "next/navigation"
import {
    IconChevronDown,
    IconDots,
    IconMessage,
    IconCheck,
    IconArrowLeft,
    IconWorld,
} from "@tabler/icons-react"
import {
    AsYouType,
    getCountries,
    getCountryCallingCode,
    parsePhoneNumberFromString,
    type CountryCode,
} from "libphonenumber-js/min"
import flags from "react-phone-number-input/flags"
import { saveBusinessContact, saveBusinessDetails, saveBusinessSocials } from "@/actions/onboarding"
import { countryCodes } from "../../../convex/lib/countries"
import { cn } from "@/lib/utils"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import { Select } from "@base-ui/react/select"
import { Tooltip } from "@base-ui/react/tooltip"
import AgentDesign from "./agent-design"
import { BusinessField, BusinessSelectOptions, BusinessSelectTrigger } from "./business-fields"
import BusinessCategoryPicker from "./business-category-picker"
import DashboardPreview from "./dashboard-preview"
import {
    saveWorkspacePreview,
    useWorkspacePreview,
    type AgentConfiguration,
} from "./workspace-preview-store"

const regionCodes = countryCodes
const regionNames = new Intl.DisplayNames(["en"], { type: "region" })
const countries = regionCodes
    .map((code) => ({ code, name: regionNames.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name))

const phoneCountries = getCountries()
    .map((code) => ({
        code,
        name: regionNames.of(code) ?? code,
        callingCode: getCountryCallingCode(code),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

function PhoneCountryFlag({ country }: { country?: CountryCode }) {
    const Flag = country && flags[country]
    if (!Flag) return <IconWorld size={17} aria-hidden="true" />
    return (
        <span
            aria-hidden="true"
            className="h-3 w-[18px] shrink-0 overflow-hidden rounded-[2px] [&>svg]:block [&>svg]:size-full"
        >
            <Flag title="" />
        </span>
    )
}

type BusinessDetails = {
    businessName: string
    branches: number
    country: string
    city: string
    phone?: string
    industry?: string
    subcategory?: string
    website?: string
    socials?: Record<string, string>
}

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

export default function BusinessOnboarding({
    userId,
    initial,
    name,
    step: initialStep = 1,
}: {
    userId: string
    initial: BusinessDetails | null
    name: string
    step?: 1 | 2 | 3 | 4
}) {
    const router = useRouter()
    const searchParams = useSearchParams()
    const requestedStep = Number(searchParams.get("step") ?? initialStep)
    const step = (requestedStep >= 1 && requestedStep <= 4 ? requestedStep : initialStep) as
        | 1
        | 2
        | 3
        | 4
    const [slideDirection, setSlideDirection] = useState(1)

    function navigateStep(next: 1 | 2 | 3 | 4) {
        if (next === step || creatingAgent) return
        setSlideDirection(next > step ? 1 : -1)
        // Update Next's search params locally without another server render.
        window.history.pushState(null, "", `/onboarding?step=${next}`)
        window.scrollTo({ top: 0, behavior: "instant" })
    }

    useEffect(() => {
        const onBackForward = () => {
            const next = Number(new URLSearchParams(window.location.search).get("step") ?? 1)
            setSlideDirection(next < step ? -1 : 1)
        }
        window.addEventListener("popstate", onBackForward)
        return () => window.removeEventListener("popstate", onBackForward)
    }, [step])
    const [businessName, setBusinessName] = useState(initial?.businessName ?? "")
    const [branches, setBranches] = useState(initial?.branches ?? 1)
    const [customBranches, setCustomBranches] = useState((initial?.branches ?? 1) > 5)
    const [country, setCountry] = useState(initial?.country ?? "")
    const [city, setCity] = useState(initial?.city ?? "")
    const [phoneDetails, setPhoneDetails] = useState(() => {
        const defaultCountry = phoneCountries.find(
            (item) => item.code === initial?.country,
        )?.code
        const saved = initial?.phone
            ? parsePhoneNumberFromString(initial.phone, defaultCountry)
            : undefined
        return {
            country: saved?.country,
            number: saved?.nationalNumber ?? initial?.phone ?? "",
        }
    })
    const [phoneError, setPhoneError] = useState("")
    const [website, setWebsite] = useState(initial?.website?.replace(/^https?:\/\//i, "") ?? "")
    const [noWebsite, setNoWebsite] = useState(Boolean(initial?.industry && !initial.website))
    const [category, setCategory] = useState(initial?.industry ?? "")
    const [subcategory, setSubcategory] = useState(initial?.subcategory ?? "")
    const [socials, setSocials] = useState<Record<string, string>>(initial?.socials ?? {})
    const [pending, setPending] = useState(false)
    const [error, setError] = useState("")
    const [sessionExpired, setSessionExpired] = useState(false)
    const [menuOpen, setMenuOpen] = useState(false)
    const [loggingOut, setLoggingOut] = useState(false)
    const [creatingAgent, setCreatingAgent] = useState(false)
    const preview = useWorkspacePreview(userId)
    const [transitionStage, setTransitionStage] = useState<
        "idle" | "preview-out" | "scrolling" | "form-out"
    >("idle")
    const workspaceActive =
        step === 4 && searchParams.get("preview") === "1" && preview !== null
    const formAway = step === 4 && (workspaceActive || transitionStage === "form-out")
    const reduceMotion = useReducedMotion()
    const valid = Boolean(
        businessName.trim() &&
        country &&
        city.trim() &&
        Number.isSafeInteger(branches) &&
        branches > 0,
    )
    const businessPhoneCountry = phoneCountries.find((item) => item.code === country)
    const numberCountry = phoneCountries.find((item) => item.code === phoneDetails.country)
    const phoneCountry = businessPhoneCountry ?? numberCountry
    const callingCode = phoneCountry ? `+${phoneCountry.callingCode}` : ""
    const differentCallingCode =
        businessPhoneCountry &&
        numberCountry &&
        businessPhoneCountry.callingCode !== numberCountry.callingCode
    const localNumber = differentCallingCode ? "" : phoneDetails.number
    const phone = localNumber.trim()
        ? [callingCode, localNumber.trim()].filter(Boolean).join(" ")
        : ""
    const phoneDigits = phone.replace(/\D/g, "")
    const validPhone =
        phoneDigits.length >= 7 &&
        phoneDigits.length <= 15 &&
        /^\+?[\d\s().-]+$/.test(phone.trim())
    const validWebsite = (() => {
        if (noWebsite) return true
        try {
            const url = new URL(`https://${website.trim()}`)
            return (
                !/\s/.test(website) &&
                url.hostname.includes(".") &&
                !url.username &&
                !url.password
            )
        } catch {
            return false
        }
    })()
    const validBusinessDetails = Boolean(validPhone && category && validWebsite && !phoneError)
    const changed = () => {
        setError("")
    }

    function changeCountry(value: string | null) {
        if (phoneDetails.number.trim() && !phoneDetails.country && phoneCountry) {
            setPhoneDetails({ ...phoneDetails, country: phoneCountry.code })
        }
        setCountry(value ?? "")
        setPhoneError("")
        changed()
    }

    function changePhoneCountry(code: CountryCode | null) {
        setPhoneDetails((details) => ({ ...details, country: code ?? undefined }))
        changed()
    }

    function changePhone(value: string) {
        const number = value
            .replace(/[^\d+ ().-]/g, "")
            .trimStart()
            .replace(/(?!^)\+/g, "")
        const international = number.trim().replace(/^00/, "+")
        if (international.startsWith("+")) {
            const parser = new AsYouType()
            parser.input(international)
            const parsed = parser.getNumber()
            if (!parsed) return
            if (
                businessPhoneCountry &&
                parsed.countryCallingCode !== businessPhoneCountry.callingCode
            ) {
                setPhoneError(
                    `Enter a number with the ${callingCode} calling code, or change your country in step 1.`,
                )
                return
            }
            const possibleCountries = parsed.getPossibleCountries()
            const parsedCountry =
                parsed.country ??
                (phoneCountry && possibleCountries.includes(phoneCountry.code)
                    ? phoneCountry.code
                    : possibleCountries[0])
            if (!parsedCountry) return
            setPhoneDetails({ country: parsedCountry, number: parsed.nationalNumber })
        } else {
            setPhoneDetails((details) => ({
                country: businessPhoneCountry?.code ?? details.country,
                number,
            }))
        }
        setPhoneError("")
        changed()
    }

    const business = {
        name: businessName.trim() || "Acme Inc.",
        category,
        subcategory,
        branches,
        city,
        country: country ? (regionNames.of(country) ?? country) : "",
        phone,
        website,
        socials,
    }

    async function createAgentPreview(agent: AgentConfiguration) {
        if (creatingAgent) return
        setCreatingAgent(true)
        const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))
        await wait(reduceMotion ? 500 : 1200)
        setTransitionStage("preview-out")
        await wait(reduceMotion ? 0 : 900)
        setTransitionStage("scrolling")
        const startY = window.scrollY
        if (reduceMotion || startY < 2) window.scrollTo({ top: 0, behavior: "instant" })
        else
            await new Promise<void>((resolve) => {
                const start = performance.now()
                function frame(now: number) {
                    const progress = Math.min((now - start) / 950, 1)
                    const eased =
                        progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
                    window.scrollTo({ top: startY * (1 - eased), behavior: "instant" })
                    if (progress < 1) requestAnimationFrame(frame)
                    else resolve()
                }
                requestAnimationFrame(frame)
            })
        await wait(reduceMotion ? 0 : 200)
        setTransitionStage("form-out")
        await wait(reduceMotion ? 0 : 1000)
        saveWorkspacePreview(userId, {
            agent,
            business,
            messages: [
                {
                    role: "agent",
                    text: `Hi there, I’m ${agent.name}, the AI assistant for ${business.name}. How can I help you today?`,
                },
            ],
        })
        window.history.replaceState(null, "", "/onboarding?step=4&preview=1")
        await wait(reduceMotion ? 0 : 1650)
        setTransitionStage("idle")
        setCreatingAgent(false)
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!valid || pending) return
        setPending(true)
        setError("")
        setSessionExpired(false)
        try {
            const result = await saveBusinessDetails({
                businessName: businessName.trim(),
                branches,
                country,
                city: city.trim(),
            })
            if (!result.ok) {
                setError(result.error)
                setSessionExpired(Boolean(result.sessionExpired))
                return
            }
            navigateStep(2)
        } catch {
            setError(
                "We couldn’t save your details. Please check your connection and try again.",
            )
        } finally {
            setPending(false)
        }
    }

    async function submitContact(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!validBusinessDetails || pending) return
        setPending(true)
        setError("")
        try {
            const result = await saveBusinessContact(phone, {
                industry: category,
                subcategory,
                website: noWebsite ? "" : `https://${website.trim()}`,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            })
            if (!result.ok) {
                setError(result.error)
                return
            }
            navigateStep(3)
        } catch {
            setError("We couldn’t save your details. Please try again.")
        } finally {
            setPending(false)
        }
    }

    async function submitSocials(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (pending) return
        setPending(true)
        setError("")
        try {
            const result = await saveBusinessSocials(socials)
            if (!result.ok) {
                setError(result.error)
                return
            }
            navigateStep(4)
        } catch {
            setError("Unable to save your social profiles. Please try again.")
        } finally {
            setPending(false)
        }
    }

    async function logout() {
        if (loggingOut) return
        setLoggingOut(true)
        try {
            const result = await authClient.signOut()
            if (result.error) throw new Error("Logout failed")
            router.replace("/sign-in")
            router.refresh()
        } catch {
            setError("Unable to log out. Please try again.")
            setLoggingOut(false)
        }
    }

    function renderStepForm() {
        if (step === 1) {
            return (
                <form onSubmit={submit} className="mt-7 sm:mt-[clamp(18px,2vw,28px)]">
                    <fieldset disabled={pending} className="space-y-1.5">
                        <BusinessField
                            label="Business Name"
                            name="businessName"
                            required
                            maxLength={120}
                            autoComplete="organization"
                            placeholder="Acme Inc."
                            value={businessName}
                            onChange={(event) => {
                                setBusinessName(event.target.value)
                                changed()
                            }}
                        />
                        <Select.Root<number | "custom">
                            name="branchChoice"
                            value={customBranches ? "custom" : branches}
                            disabled={pending}
                            onValueChange={(value) => {
                                if (value === null) return
                                if (value === "custom") {
                                    setCustomBranches(true)
                                    setBranches(0)
                                } else if (typeof value === "number") {
                                    setCustomBranches(false)
                                    setBranches(value)
                                }
                                changed()
                            }}
                        >
                            <BusinessSelectTrigger label="Branches/Locations">
                                <Select.Value>
                                    {customBranches ? "Enter another number…" : branches}
                                </Select.Value>
                            </BusinessSelectTrigger>
                            <BusinessSelectOptions
                                collisionAvoidance={{
                                    side: "none",
                                    align: "shift",
                                }}
                                className="max-h-[min(214px,var(--available-height))]"
                            >
                                {Array.from({ length: 5 }, (_, i) => (
                                    <Select.Item
                                        key={i + 1}
                                        value={i + 1}
                                        className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2
                                                   text-xs outline-none data-highlighted:bg-muted
                                                   data-selected:bg-primary/10 data-selected:text-primary"
                                    >
                                        <Select.ItemText>{i + 1}</Select.ItemText>
                                        <Select.ItemIndicator>
                                            <IconCheck size={14} />
                                        </Select.ItemIndicator>
                                    </Select.Item>
                                ))}
                                <Select.Item
                                    value="custom"
                                    className="mt-1 flex cursor-pointer items-center justify-between rounded-lg border-t
                                               border-border px-3 py-2 text-xs text-primary outline-none
                                               data-highlighted:bg-primary/10"
                                >
                                    <Select.ItemText>Enter another number…</Select.ItemText>
                                    <Select.ItemIndicator>
                                        <IconCheck size={14} />
                                    </Select.ItemIndicator>
                                </Select.Item>
                            </BusinessSelectOptions>
                        </Select.Root>
                        {customBranches && (
                            <BusinessField
                                label="Number of locations"
                                name="branches"
                                type="number"
                                inputMode="numeric"
                                required
                                min={1}
                                step={1}
                                placeholder="Enter exact number"
                                value={branches || ""}
                                onChange={(event) => {
                                    setBranches(Number(event.target.value))
                                    changed()
                                }}
                            />
                        )}
                        <div className="grid grid-cols-2 gap-1.5">
                            <Select.Root<string>
                                name="country"
                                required
                                autoComplete="country"
                                value={country || null}
                                disabled={pending}
                                onValueChange={changeCountry}
                            >
                                <BusinessSelectTrigger label="Country">
                                    <Select.Value
                                        className={cn(
                                            "min-w-0 truncate",
                                            !country && "text-muted-foreground",
                                        )}
                                    >
                                        {countries.find((item) => item.code === country)
                                            ?.name ?? "Select country"}
                                    </Select.Value>
                                </BusinessSelectTrigger>
                                <BusinessSelectOptions
                                    collisionAvoidance={{
                                        side: "none",
                                        align: "shift",
                                    }}
                                    data-slot="select-content"
                                    className="max-h-[min(174px,var(--available-height))] max-w-[calc(100vw-32px)]
                                               min-w-[220px]"
                                >
                                    {countries.map((item) => (
                                        <Select.Item
                                            key={item.code}
                                            value={item.code}
                                            title={item.name}
                                            className="flex h-8 cursor-pointer items-center justify-between gap-3 rounded-lg
                                                       px-3 text-xs outline-none data-highlighted:bg-muted
                                                       data-selected:bg-primary/10 data-selected:text-primary"
                                        >
                                            <Select.ItemText className="truncate">
                                                {item.name}
                                            </Select.ItemText>
                                            <Select.ItemIndicator className="shrink-0">
                                                <IconCheck size={14} />
                                            </Select.ItemIndicator>
                                        </Select.Item>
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
                                onChange={(event) => {
                                    setCity(event.target.value)
                                    changed()
                                }}
                            />
                        </div>
                    </fieldset>
                    <Button
                        type="submit"
                        variant="bevel"
                        disabled={!valid || pending}
                        loading={pending}
                        className="mt-7 h-9 w-full rounded-lg! text-xs sm:mt-[clamp(18px,2vw,28px)]
                                   sm:h-[clamp(26px,2.7vw,36px)] sm:text-[clamp(9px,0.9vw,12px)]"
                    >
                        Continue
                    </Button>
                    {error && (
                        <p
                            role="alert"
                            className="mt-3 text-xs leading-relaxed text-destructive"
                        >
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

        if (step === 2) {
            return (
                <form onSubmit={submitContact} className="mt-7 sm:mt-[clamp(18px,2vw,28px)]">
                    <div className="space-y-1.5">
                        <div>
                            <label
                                htmlFor="business-phone"
                                className="mb-1.5 block text-[11px] sm:text-[clamp(8px,0.8vw,11px)]"
                            >
                                Business Number{" "}
                                <span aria-hidden="true" className="text-primary">
                                    *
                                </span>
                            </label>
                            <div
                                className="flex h-10 items-stretch rounded-[10px] border border-border bg-card
                                           transition-colors focus-within:border-primary"
                            >
                                {country ? (
                                    <span className="flex shrink-0 items-center border-r border-border px-3">
                                        <PhoneCountryFlag
                                            country={businessPhoneCountry?.code}
                                        />
                                    </span>
                                ) : (
                                    <Select.Root<CountryCode>
                                        value={phoneCountry?.code ?? null}
                                        onValueChange={changePhoneCountry}
                                        disabled={pending}
                                    >
                                        <Select.Trigger
                                            aria-label={
                                                phoneCountry
                                                    ? `Phone country: ${phoneCountry.name}`
                                                    : "Select phone country"
                                            }
                                            className="group flex shrink-0 cursor-pointer items-center gap-1.5
                                                       rounded-l-[9px] border-r border-border px-2.5 text-muted-foreground
                                                       outline-none hover:bg-surface focus-visible:bg-primary/10
                                                       data-popup-open:bg-surface"
                                        >
                                            <PhoneCountryFlag country={phoneCountry?.code} />
                                            <Select.Icon>
                                                <IconChevronDown
                                                    size={12}
                                                    aria-hidden="true"
                                                    className="transition-transform group-data-popup-open:rotate-180"
                                                />
                                            </Select.Icon>
                                        </Select.Trigger>
                                        <BusinessSelectOptions
                                            data-slot="select-content"
                                            className="max-h-[min(192px,var(--available-height))] w-[260px]
                                                       max-w-[calc(100vw-32px)]"
                                        >
                                            {phoneCountries.map((item) => (
                                                <Select.Item
                                                    key={item.code}
                                                    value={item.code}
                                                    className="flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2.5
                                                               text-xs outline-none data-highlighted:bg-muted
                                                               data-selected:bg-primary/10 data-selected:text-primary"
                                                >
                                                    <PhoneCountryFlag country={item.code} />
                                                    <Select.ItemText className="min-w-0 flex-1 truncate">
                                                        {item.name}
                                                    </Select.ItemText>
                                                    <span className="shrink-0 text-muted-foreground">
                                                        +{item.callingCode}
                                                    </span>
                                                </Select.Item>
                                            ))}
                                        </BusinessSelectOptions>
                                    </Select.Root>
                                )}
                                <div className="flex min-w-0 flex-1 items-center gap-2 px-3">
                                    {callingCode && (
                                        <span
                                            id="business-phone-code"
                                            className="shrink-0 text-[13px] text-muted-foreground tabular-nums"
                                        >
                                            {callingCode}
                                        </span>
                                    )}
                                    <input
                                        id="business-phone"
                                        name="businessPhone"
                                        type="tel"
                                        autoComplete="tel-national"
                                        aria-describedby={
                                            [
                                                callingCode && "business-phone-code",
                                                phoneError && "business-phone-error",
                                            ]
                                                .filter(Boolean)
                                                .join(" ") || undefined
                                        }
                                        aria-invalid={Boolean(phoneError)}
                                        required
                                        disabled={pending}
                                        placeholder="Enter phone number"
                                        value={localNumber}
                                        onChange={(event) => changePhone(event.target.value)}
                                        className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-foreground
                                                   outline-none placeholder:text-muted-foreground disabled:opacity-60"
                                    />
                                </div>
                            </div>
                            {phoneError && (
                                <p
                                    id="business-phone-error"
                                    role="alert"
                                    className="mt-1.5 text-xs text-destructive"
                                >
                                    {phoneError}
                                </p>
                            )}
                        </div>
                        <BusinessField
                            label={
                                <>
                                    Business Website
                                    {!noWebsite && (
                                        <span aria-hidden="true" className="text-primary">
                                            {" "}
                                            *
                                        </span>
                                    )}
                                </>
                            }
                            prefixText="https://"
                            aria-label="Business Website"
                            name="businessWebsite"
                            type="text"
                            required={!noWebsite}
                            disabled={noWebsite}
                            inputMode="url"
                            autoComplete="url"
                            placeholder="example.com"
                            value={website}
                            onChange={(event) =>
                                setWebsite(event.target.value.replace(/^https?:\/\//i, ""))
                            }
                        />
                        <fieldset className="flex flex-col gap-2 px-1 pt-2 text-[11px] text-muted-foreground">
                            <legend className="sr-only">Business website availability</legend>
                            <label className="flex cursor-pointer items-center gap-2">
                                <input
                                    type="checkbox"
                                    name="noWebsite"
                                    checked={noWebsite}
                                    onChange={(event) => {
                                        setNoWebsite(event.target.checked)
                                        if (event.target.checked) setWebsite("")
                                    }}
                                    className="size-3.5 shrink-0 cursor-pointer appearance-none rounded-full border
                                               border-neutral bg-card checked:border-primary checked:bg-primary
                                               checked:inset-ring-3 checked:inset-ring-card focus-visible:outline-2
                                               focus-visible:outline-offset-2 focus-visible:outline-primary"
                                />
                                I don’t have a business website
                            </label>
                        </fieldset>
                    </div>
                    <BusinessCategoryPicker
                        categories={businessCategories}
                        category={category}
                        subcategory={subcategory}
                        onChange={(nextCategory, nextSubcategory) => {
                            setCategory(nextCategory)
                            setSubcategory(nextSubcategory)
                        }}
                    />
                    <Button
                        type="submit"
                        variant="bevel"
                        disabled={!validBusinessDetails || pending}
                        loading={pending}
                        className="mt-6 h-9 w-full rounded-lg! text-xs"
                    >
                        Continue
                    </Button>
                    {error && (
                        <p role="alert" className="mt-3 text-xs text-destructive">
                            {error}
                        </p>
                    )}
                </form>
            )
        }

        if (step === 3) {
            return (
                <form
                    onSubmit={submitSocials}
                    className="mt-7 sm:mt-[clamp(18px,2vw,28px)]"
                >
                    <div className="space-y-3">
                        <h2 className="text-xs font-medium">
                            Social profiles{" "}
                            <span className="ml-1 font-normal text-muted-foreground">
                                Optional
                            </span>
                        </h2>
                        <div className="mt-3 space-y-2">
                            {[
                                {
                                    name: "Instagram",
                                    placeholder: "https://instagram.com/yourbusiness",
                                },
                                {
                                    name: "X",
                                    placeholder: "https://x.com/yourbusiness",
                                },
                                {
                                    name: "Facebook",
                                    placeholder: "https://facebook.com/yourbusiness",
                                },
                                {
                                    name: "TikTok",
                                    placeholder: "https://tiktok.com/@yourbusiness",
                                },
                                {
                                    name: "LinkedIn",
                                    placeholder: "https://linkedin.com/company/yourbusiness",
                                },
                            ].map((platform) => (
                                <BusinessField
                                    key={platform.name}
                                    label={platform.name}
                                    name={platform.name.toLowerCase()}
                                    type="url"
                                    inputMode="url"
                                    placeholder={platform.placeholder}
                                    value={socials[platform.name] ?? ""}
                                    onChange={(event) =>
                                        setSocials((values) => ({
                                            ...values,
                                            [platform.name]: event.target.value,
                                        }))
                                    }
                                />
                            ))}
                        </div>
                    </div>
                    <Button
                        type="submit"
                        variant="bevel"
                        disabled={pending}
                        loading={pending}
                        className="mt-6 h-9 w-full rounded-lg! text-xs"
                    >
                        Continue
                    </Button>
                    {error && <p role="alert" className="mt-3 text-xs text-destructive">{error}</p>}
                </form>
            )
        }

        return (
            <AgentDesign
                category={category}
                creating={creatingAgent}
                onCreate={createAgentPreview}
            />
        )
    }

    return (
        <main
            className={cn(
                "relative isolate min-h-dvh overflow-hidden bg-card text-foreground",
                workspaceActive && "h-dvh",
            )}
        >
            <motion.div
                aria-hidden="true"
                animate={{ opacity: workspaceActive ? 0 : 1 }}
                className="pointer-events-none absolute inset-y-0 right-0 left-[43.7%] hidden border-l border-border
                           bg-surface sm:block"
            />
            <header
                className="absolute inset-x-0 top-0 z-40 flex h-16 items-center justify-between px-5
                           sm:h-[clamp(36px,4.8vw,64px)]"
            >
                <Link
                    href={marketingHref("/")}
                    aria-label="Culio home"
                    className="flex items-center gap-1"
                >
                    <Image
                        src="/assets/culio-logo-icon.svg"
                        width={25}
                        height={25}
                        alt=""
                        priority
                    />
                    <span className="text-lg font-semibold tracking-[-0.8px] sm:text-[clamp(12px,1.4vw,18px)]">
                        Culio
                    </span>
                </Link>
                {!workspaceActive && (
                    <nav
                        aria-label={`Onboarding steps, step ${step} of 4`}
                        className="absolute left-1/2 flex -translate-x-1/2 items-center sm:left-[21.85%]"
                    >
                        {[
                            "Business Details",
                            "Contact & Industry",
                            "Social Profiles",
                            "Configure Your Agent",
                        ].map((label, index) => {
                            const item = (index + 1) as 1 | 2 | 3 | 4
                            const dot = (
                                <span
                                    className={cn(
                                        "h-1.5 rounded-full transition-colors",
                                        item === step
                                            ? "w-7 bg-primary"
                                            : item < step
                                              ? "w-1.5 bg-primary group-hover:bg-primary/85"
                                              : "w-1.5 bg-border",
                                    )}
                                />
                            )

                            const canGoBack = item < step && !creatingAgent && !pending
                            return (
                                <Tooltip.Root key={item}>
                                    <Tooltip.Trigger
                                        delay={150}
                                        render={
                                            canGoBack ? (
                                                <Link
                                                    href={`/onboarding?step=${item}`}
                                                    onClick={(event) => {
                                                        event.preventDefault()
                                                        navigateStep(item)
                                                    }}
                                                />
                                            ) : (
                                                <span
                                                    role="img"
                                                    tabIndex={0}
                                                    aria-current={
                                                        step === item ? "step" : undefined
                                                    }
                                                />
                                            )
                                        }
                                        aria-label={`${canGoBack ? "Back to step" : "Step"} ${item}: ${label}`}
                                        className={cn(
                                            "group flex h-7 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-primary",
                                            item === step ? "w-9" : "w-4",
                                            canGoBack ? "cursor-pointer" : "cursor-default",
                                        )}
                                    >
                                        {dot}
                                    </Tooltip.Trigger>
                                    <Tooltip.Portal>
                                        <Tooltip.Positioner
                                            side="bottom"
                                            sideOffset={5}
                                            className="z-50"
                                        >
                                            <Tooltip.Popup
                                                className="origin-(--transform-origin) rounded-lg bg-foreground px-3 py-2
                                                           text-[11px] leading-none text-background shadow-md
                                                           shadow-foreground/15 motion-reduce:animate-none
                                                           data-open:animate-in data-open:duration-150 data-open:fade-in-0
                                                           data-closed:animate-out data-closed:duration-100
                                                           data-closed:fade-out-0"
                                            >
                                                Step {item}: {label}
                                            </Tooltip.Popup>
                                        </Tooltip.Positioner>
                                    </Tooltip.Portal>
                                </Tooltip.Root>
                            )
                        })}
                    </nav>
                )}
                <div className="flex items-center gap-5 text-muted-foreground">
                    <a
                        href="mailto:contact@culio.co"
                        className="flex items-center gap-1 text-[11px] hover:text-foreground"
                    >
                        <IconMessage size={13} stroke={1.4} />
                        <span className="hidden sm:inline">Help</span>
                    </a>
                    <div className="relative">
                        <button
                            type="button"
                            aria-label="Account options"
                            aria-expanded={menuOpen}
                            aria-controls="onboarding-account-options"
                            onClick={() => setMenuOpen(!menuOpen)}
                            className="flex size-7 cursor-pointer items-center justify-center rounded-md
                                       hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
                        >
                            <IconDots size={16} />
                        </button>
                        {menuOpen && (
                            <div
                                id="onboarding-account-options"
                                className="absolute top-9 right-0 z-50 w-36 rounded-xl border border-border bg-card p-1
                                           shadow-sm"
                            >
                                <button
                                    type="button"
                                    onClick={logout}
                                    disabled={loggingOut}
                                    className="w-full cursor-pointer rounded-lg px-3 py-2 text-left text-xs
                                               hover:bg-surface disabled:opacity-50"
                                >
                                    {loggingOut ? "Logging out…" : "Log out"}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            <motion.div
                inert={formAway}
                aria-hidden={formAway}
                animate={{ x: formAway ? "-110%" : "0%", opacity: formAway ? 0 : 1 }}
                transition={{ duration: reduceMotion ? 0 : 0.95, ease: [0.45, 0, 0.2, 1] }}
                className="relative z-10 flex min-h-dvh w-full items-center px-6 pt-24 pb-12
                           sm:w-[43.7%] sm:px-[7.6vw] sm:pt-20 sm:pb-10"
            >
                <AnimatePresence initial={false} mode="wait" custom={slideDirection}>
                    <motion.section
                        key={step}
                        custom={slideDirection}
                        variants={{
                            enter: (direction: number) => ({
                                opacity: 0,
                                x: reduceMotion ? 0 : direction * 28,
                            }),
                            visible: {
                                opacity: 1,
                                x: 0,
                                transition: {
                                    duration: reduceMotion ? 0 : 0.22,
                                    ease: "easeOut",
                                },
                            },
                            exit: (direction: number) => ({
                                opacity: 0,
                                x: reduceMotion ? 0 : direction * -20,
                                transition: {
                                    duration: reduceMotion ? 0 : 0.14,
                                    ease: "easeIn",
                                },
                            }),
                        }}
                        initial="enter"
                        animate="visible"
                        exit="exit"
                        className="mx-auto w-full max-w-90 md:mx-0"
                    >
                        <div
                            className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px]
                                       leading-none"
                        >
                            {step > 1 && (
                                <Link
                                    href={`/onboarding?step=${step - 1}`}
                                    onClick={(event) => {
                                        event.preventDefault()
                                        if (!pending) navigateStep((step - 1) as 1 | 2 | 3)
                                    }}
                                    aria-label="Back to previous step"
                                    className="flex size-3.5 items-center justify-center rounded-full bg-primary
                                               text-primary-foreground"
                                >
                                    <IconArrowLeft size={10} />
                                </Link>
                            )}
                            Step {step}/4
                        </div>
                        <h1
                            className="mt-3 text-[18px] leading-snug font-medium tracking-[-0.6px]
                                       sm:text-[clamp(12px,1.35vw,18px)]"
                        >
                            {step === 1
                                ? "Can you tell us about your company"
                                : step === 2
                                  ? `Tell us more about ${businessName.trim() || "Acme Inc."}`
                                  : step === 3
                                    ? "Where can we find your business?"
                                    : "Make your agent your own"}
                        </h1>
                        <p
                            className="mt-1 text-[12px] leading-relaxed text-muted-foreground
                                       sm:text-[clamp(9px,0.9vw,12px)]"
                        >
                            {step === 1
                                ? "Start with your business name and where you operate."
                                : step === 2
                                  ? "Add your contact details, website, and business category."
                                  : step === 3
                                    ? "Add links to your business’s social profiles."
                                    : "Choose your agent’s capabilities, name, and communication style."}
                        </p>

                        {renderStepForm()}
                    </motion.section>
                </AnimatePresence>
            </motion.div>
            <DashboardPreview
                userId={userId}
                businessName={businessName}
                name={name}
                agent={workspaceActive ? preview.agent : null}
                departing={step === 4 && !workspaceActive && transitionStage !== "idle"}
                ready={!creatingAgent}
                business={workspaceActive ? preview.business : business}
            />
        </main>
    )
}
