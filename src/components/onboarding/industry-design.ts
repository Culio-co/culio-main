export const subcategoryMaxLength = 80

export const industries: Record<
    string,
    { subcategories: string[]; capabilities: [string, string][] }
> = {
    "Beauty, grooming, and wellness": {
        subcategories: ["Hair salon", "Barbershop", "Spa", "Nail salon", "Wellness studio"],
        capabilities: [
            ["Book appointments", "Help customers choose a service and request a time."],
            ["Recommend services", "Explain treatments, pricing, and preparation."],
            ["Bring customers back", "Follow up after visits and invite repeat bookings."],
            ["Reduce no-shows", "Send appointment reminders and handle changes."],
        ],
    },
    "Restaurant, cafe, or bar": {
        subcategories: ["Restaurant", "Cafe", "Bar", "Bakery", "Catering"],
        capabilities: [
            ["Take reservations", "Collect party size, preferred time, and special requests."],
            ["Answer menu questions", "Help with dishes, prices, and dietary requirements."],
            ["Capture catering enquiries", "Gather event details for your team to follow up."],
            ["Bring guests back", "Share relevant offers with returning customers."],
        ],
    },
    "Home services": {
        subcategories: ["Cleaning", "Plumbing", "Electrical", "Repairs", "Landscaping"],
        capabilities: [
            ["Qualify job enquiries", "Collect the job type, address, and urgency."],
            ["Arrange service visits", "Help customers request an available appointment."],
            ["Collect quote requests", "Gather details your team needs to prepare a quote."],
            ["Follow up on jobs", "Check in after a service and encourage repeat bookings."],
        ],
    },
    "Education or training": {
        subcategories: [
            "School",
            "Tutoring",
            "Professional training",
            "Online courses",
            "Language school",
        ],
        capabilities: [
            [
                "Answer course questions",
                "Explain courses, fees, schedules, and entry requirements.",
            ],
            ["Qualify prospective students", "Learn what students want to study and when."],
            ["Book consultations", "Arrange admissions calls or trial lessons."],
            ["Follow up on enrolments", "Help interested students take their next step."],
        ],
    },
    Retail: {
        subcategories: [
            "Fashion",
            "Electronics",
            "Home and lifestyle",
            "Food and groceries",
            "Other retail",
        ],
        capabilities: [
            ["Recommend products", "Help shoppers find products that fit their needs."],
            ["Answer product questions", "Explain features, sizes, and availability."],
            [
                "Handle order enquiries",
                "Guide customers through delivery and return questions.",
            ],
            ["Recover interested shoppers", "Follow up on product enquiries with permission."],
        ],
    },
    Fitness: {
        subcategories: ["Gym", "Personal training", "Yoga or Pilates", "Sports coaching"],
        capabilities: [
            ["Recommend memberships", "Match customers with suitable plans or classes."],
            ["Book trial sessions", "Collect preferences and arrange an introductory session."],
            ["Answer class questions", "Explain timetables, equipment, and preparation."],
            ["Re-engage members", "Invite members back and share relevant updates."],
        ],
    },
    "Healthcare-adjacent services": {
        subcategories: [
            "Dental practice",
            "Optical services",
            "Physiotherapy",
            "Wellness services",
        ],
        capabilities: [
            [
                "Handle appointment enquiries",
                "Collect preferred times and route requests to your team.",
            ],
            [
                "Explain service logistics",
                "Share opening hours, locations, and visit preparation.",
            ],
            ["Send visit reminders", "Help customers remember appointments."],
            ["Hand off sensitive questions", "Route clinical questions to a qualified person."],
        ],
    },
    "Events and creative services": {
        subcategories: [
            "Event planning",
            "Photography",
            "Design studio",
            "Entertainment",
            "Venue",
        ],
        capabilities: [
            [
                "Qualify event enquiries",
                "Gather dates, guest counts, budgets, and preferences.",
            ],
            ["Explain packages", "Help customers understand your services and pricing."],
            ["Book discovery calls", "Arrange a conversation with your team."],
            ["Follow up on proposals", "Keep interested clients moving toward a booking."],
        ],
    },
    "Professional services": {
        subcategories: [
            "Consulting",
            "Accounting",
            "Legal services",
            "Agency",
            "Other professional services",
        ],
        capabilities: [
            ["Qualify new clients", "Understand the enquiry and collect relevant details."],
            ["Book consultations", "Arrange an introductory conversation with your team."],
            ["Explain services", "Share your scope, process, and engagement options."],
            [
                "Route specialist questions",
                "Hand off advice and complex enquiries to your team.",
            ],
        ],
    },
    HVAC: {
        subcategories: [
            "Air conditioning",
            "Heating",
            "Ventilation",
            "HVAC installation",
            "HVAC maintenance",
            "All of the above",
        ],
        capabilities: [
            [
                "Capture service enquiries",
                "Collect equipment details, location, and the service needed.",
            ],
            [
                "Book service visits",
                "Help customers request repairs or maintenance appointments.",
            ],
            [
                "Collect installation quote requests",
                "Gather requirements for your team to prepare a quote.",
            ],
            ["Send maintenance reminders", "Follow up with customers about routine servicing."],
        ],
    },
    Roofing: {
        subcategories: [
            "Residential roofing",
            "Commercial roofing",
            "Roof repairs",
            "Roof replacements",
            "Roof inspections",
        ],
        capabilities: [
            [
                "Capture roofing enquiries",
                "Collect property details and the type of roofing work needed.",
            ],
            [
                "Arrange roof inspections",
                "Help customers request an inspection with your team.",
            ],
            [
                "Collect quote requests",
                "Gather project details for repairs or roof replacements.",
            ],
            [
                "Follow up on estimates",
                "Check in with customers after an inspection or estimate.",
            ],
        ],
    },
    "Real Estate": {
        subcategories: [
            "Residential sales",
            "Rentals",
            "Commercial property",
            "Property management",
            "Real estate agency",
        ],
        capabilities: [
            [
                "Answer property questions",
                "Share available listing details, prices, and amenities.",
            ],
            ["Arrange property viewings", "Collect preferred properties and viewing times."],
            [
                "Capture buyer and renter enquiries",
                "Gather location, budget, and property preferences.",
            ],
            [
                "Follow up with interested clients",
                "Help prospective clients take the next step with your team.",
            ],
        ],
    },
    Other: {
        subcategories: ["Other business"],
        capabilities: [
            ["Answer business questions", "Share information from your business knowledge."],
            ["Capture new enquiries", "Collect contact details and understand customer needs."],
            ["Arrange appointments", "Help customers request time with your team."],
            ["Hand off to your team", "Route conversations that need a person."],
        ],
    },
}

export function industryFor(category: string) {
    return industries[category] ?? industries.Other
}
