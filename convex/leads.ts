import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";

export const BUSINESS_CATEGORIES = [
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
] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// E.164: "+" followed by 7-15 digits, first digit non-zero
const E164_REGEX = /^\+[1-9]\d{6,14}$/;

export const submit = mutation({
    args: {
        firstName: v.string(),
        lastName: v.string(),
        company: v.string(),
        category: v.string(),
        email: v.string(),
        phone: v.string(),
        consent: v.boolean(),
        source: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        const firstName = args.firstName.trim();
        const lastName = args.lastName.trim();
        const company = args.company.trim();
        const category = args.category.trim();
        const email = args.email.toLowerCase().trim();
        const phone = args.phone.replace(/\s+/g, "");

        if (!firstName || !lastName || !company) {
            throw new ConvexError("Please fill in all required fields.");
        }
        if (
            category &&
            !BUSINESS_CATEGORIES.includes(category as (typeof BUSINESS_CATEGORIES)[number])
        ) {
            throw new ConvexError("Please choose a business category.");
        }
        if (firstName.length > 80 || lastName.length > 80 || company.length > 120) {
            throw new ConvexError("One of the fields is too long.");
        }
        if (!EMAIL_REGEX.test(email) || email.length > 254) {
            throw new ConvexError("Please enter a valid email address.");
        }
        if (!E164_REGEX.test(phone)) {
            throw new ConvexError("Please enter a valid phone number.");
        }
        if (!args.consent) {
            throw new ConvexError("You need to accept the privacy policy to continue.");
        }

        // Dedupe on email: resubmitting is treated as success, not an error
        const existing = await ctx.db
            .query("leads")
            .withIndex("by_email", (q) => q.eq("email", email))
            .first();

        if (existing) {
            return { success: true, alreadySubmitted: true };
        }

        const now = Date.now();
        await ctx.db.insert("leads", {
            firstName,
            lastName,
            company,
            category,
            email,
            phone,
            consent: true,
            consentAt: now,
            source: args.source ?? "landing-page",
            createdAt: now,
        });

        return { success: true, alreadySubmitted: false };
    },
});
