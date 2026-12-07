"use client"

import { IconArrowLeft } from "@tabler/icons-react"
import { AsYouType, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, useTransition, type FormEvent } from "react"

import { saveBusinessContact, saveBusinessDetails, saveBusinessSocials } from "@/actions/onboarding"
import { cn } from "@/lib/utils"

import AgentDesign from "./agent-design"
import { phoneCountries, regionNames, socialProfiles, socialProfileUrl } from "./business-onboarding-data"
import { BusinessOnboardingHeader, type OnboardingStep } from "./business-onboarding-header"
import { BusinessContactStep, BusinessDetailsStep, BusinessSocialsStep } from "./business-onboarding-steps"
import DashboardPreview from "./dashboard-preview"
import { saveWorkspacePreview, useWorkspacePreview, type AgentConfiguration } from "./workspace-preview-store"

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

function isOnboardingStep(value: number): value is OnboardingStep {
    return value === 1 || value === 2 || value === 3 || value === 4
}

function isValidWebsite(website: string) {
    try {
        const url = new URL(`https://${website.trim()}`)
        return !/\s/.test(website) && url.hostname.includes(".") && !url.username && !url.password
    } catch {
        return false
    }
}

export default function BusinessOnboarding({
    userId,
    email,
    initial,
    image,
    step: initialStep = 1,
}: {
    userId: string
    email: string
    initial: BusinessDetails | null
    image?: string | null
    step?: OnboardingStep
}) {
    const router = useRouter()
    const searchParams = useSearchParams()
    const requestedStep = Number(searchParams.get("step") ?? initialStep)
    const step = isOnboardingStep(requestedStep) ? requestedStep : initialStep
    const previousStep = step - 1
    const hasPreviousStep = isOnboardingStep(previousStep)
    const [slideDirection, setSlideDirection] = useState(1)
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
    const [category, setCategory] = useState(initial?.industry ?? "")
    const [subcategory, setSubcategory] = useState(initial?.subcategory ?? "")
    const [socials, setSocials] = useState<Record<string, string>>(initial?.socials ?? {})
    const [pending, setPending] = useState(false)
    const [error, setError] = useState("")
    const [sessionExpired, setSessionExpired] = useState(false)
    const [activating, startActivation] = useTransition()
    const savedSetup = useWorkspacePreview(userId)
    const reduceMotion = useReducedMotion()

    function navigateStep(next: OnboardingStep) {
        if (next === step || activating) return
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
        function onPageShow(event: PageTransitionEvent) {
            // A restored onboarding page may belong to the account that was active before switching.
            if (event.persisted) window.location.reload()
        }
        window.addEventListener("popstate", onBackForward)
        window.addEventListener("pageshow", onPageShow)
        return () => {
            window.removeEventListener("popstate", onBackForward)
            window.removeEventListener("pageshow", onPageShow)
        }
    }, [step])

    const canContinueDetails = Boolean(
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
    const trimmedWebsite = website.trim()
    const canContinueContact = Boolean(
        validPhone && category && !phoneError && (!trimmedWebsite || isValidWebsite(trimmedWebsite)),
    )
    const socialLinks = socialProfiles.map(({ name, prefix }) => ({
        name,
        url: socialProfileUrl(prefix, socials[name] ?? ""),
    }))

    const business = {
        name: businessName.trim() || "Acme Inc.",
        category,
        subcategory: subcategory.trim(),
        branches,
        city,
        country: country ? (regionNames.of(country) ?? country) : "",
        phone,
        website: trimmedWebsite,
        socials: Object.fromEntries(socialLinks.flatMap(({ name, url }) => url ? [[name, url] as const] : [])),
    }

    function changeBranchChoice(value: number | "custom" | null) {
        if (value === null) return
        setCustomBranches(value === "custom")
        setBranches(value === "custom" ? 0 : value)
        setError("")
    }

    function changeCountry(value: string | null) {
        if (phoneDetails.number.trim() && !phoneDetails.country && phoneCountry) {
            setPhoneDetails({ ...phoneDetails, country: phoneCountry.code })
        }
        setCountry(value ?? "")
        setPhoneError("")
        setError("")
    }

    function changePhoneCountry(code: CountryCode | null) {
        setPhoneDetails((details) => ({ ...details, country: code ?? undefined }))
        setError("")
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
        setError("")
    }

    function openActivation(agent: AgentConfiguration) {
        if (activating) return
        saveWorkspacePreview(userId, { agent, business, messages: [] })
        startActivation(() => router.push("/activate"))
    }

    async function submitDetails(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!canContinueDetails || pending) return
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
        if (!canContinueContact || pending) return
        setPending(true)
        setError("")
        try {
            const result = await saveBusinessContact(phone, {
                industry: category,
                subcategory: business.subcategory,
                website: trimmedWebsite ? `https://${trimmedWebsite}` : "",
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
        const invalidProfile = socialLinks.find(({ url }) => url === null)
        if (invalidProfile) {
            setError(`Enter a valid ${invalidProfile.name} handle.`)
            return
        }
        setPending(true)
        setError("")
        try {
            const result = await saveBusinessSocials(business.socials)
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

    const stepCopy = {
        1: {
            title: "Can you tell us about your company",
            description: "Start with your business name and where you operate.",
        },
        2: {
            title: `Tell us more about ${business.name}`,
            description: "Add your contact details and business category.",
        },
        3: {
            title: "Where can we find your business?",
            description: "Add your business’s social media handles.",
        },
        4: {
            title: "Make your agent your own",
            description: "Set skills, name, and tone.",
        },
    }[step]
    const formStatus = { pending, error }

    function renderStep() {
        switch (step) {
            case 1:
                return (
                    <BusinessDetailsStep
                        {...formStatus}
                        onSubmit={submitDetails}
                        canContinue={canContinueDetails}
                        sessionExpired={sessionExpired}
                        businessName={businessName}
                        branches={branches}
                        customBranches={customBranches}
                        country={country}
                        city={city}
                        onBusinessNameChange={value => {
                            setBusinessName(value)
                            setError("")
                        }}
                        onBranchChoice={changeBranchChoice}
                        onBranchesChange={value => {
                            setBranches(value)
                            setError("")
                        }}
                        onCountryChange={changeCountry}
                        onCityChange={value => {
                            setCity(value)
                            setError("")
                        }}
                    />
                )
            case 2:
                return (
                    <BusinessContactStep
                        {...formStatus}
                        onSubmit={submitContact}
                        canContinue={canContinueContact}
                        country={country}
                        phoneCountry={phoneCountry}
                        localNumber={localNumber}
                        phoneError={phoneError}
                        website={website}
                        category={category}
                        subcategory={subcategory}
                        onPhoneCountryChange={changePhoneCountry}
                        onPhoneChange={changePhone}
                        onWebsiteChange={value => setWebsite(value.replace(/^https?:\/\//i, ""))}
                        onCategoryChange={(nextCategory, nextSubcategory) => {
                            setCategory(nextCategory)
                            setSubcategory(nextSubcategory)
                        }}
                    />
                )
            case 3:
                return (
                    <BusinessSocialsStep
                        {...formStatus}
                        onSubmit={submitSocials}
                        socials={socials}
                        onSocialChange={(name, value) => {
                            setSocials(values => ({ ...values, [name]: value }))
                            setError("")
                        }}
                    />
                )
            case 4:
                return (
                    <AgentDesign
                        key={savedSetup ? "saved" : "new"}
                        category={category}
                        initialAgent={savedSetup?.agent}
                        activating={activating}
                        onContinue={openActivation}
                    />
                )
        }
    }

    return (
        <main className="relative isolate min-h-dvh overflow-hidden bg-background text-foreground">
            <BusinessOnboardingHeader
                userId={userId}
                email={email}
                image={image}
                step={step}
                navigationDisabled={activating || pending}
                onNavigate={navigateStep}
            />

            <div
                className="relative z-10 flex min-h-dvh w-full items-center px-6 pt-24 pb-12
                           sm:w-5/12 sm:px-8 sm:pt-20 sm:pb-10 lg:px-12 xl:px-16 2xl:px-24"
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
                        className="mx-auto w-full min-w-0 max-w-sm"
                    >
                        <div className={cn(
                            "inline-flex items-center gap-1.5 rounded-full bg-muted py-1 pr-2.5 text-xs md:text-sm",
                            hasPreviousStep ? "pl-1" : "pl-2.5",
                        )}>
                            {hasPreviousStep && (
                                <Link
                                    href={`/onboarding?step=${previousStep}`}
                                    onClick={(event) => {
                                        event.preventDefault()
                                        if (!pending) navigateStep(previousStep)
                                    }}
                                    aria-label="Back to previous step"
                                    className="flex size-5 items-center justify-center rounded-full bg-primary
                                               text-primary-foreground"
                                >
                                    <IconArrowLeft className="size-3.5" />
                                </Link>
                            )}
                            Step {step}/4
                        </div>
                        <h1 className="mt-4 text-xl font-medium tracking-tight">{stepCopy.title}</h1>
                        <p className="mt-1 text-sm text-muted-foreground">{stepCopy.description}</p>

                        {renderStep()}
                    </motion.section>
                </AnimatePresence>
            </div>

            <DashboardPreview businessName={businessName} />
        </main>
    )
}
