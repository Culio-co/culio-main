import type { Doc } from "../_generated/dataModel";

const ghana = {
  first: ["Ama", "Kofi", "Akosua", "Kwame", "Esi", "Yaw", "Abena", "Kojo"],
  last: ["Mensah", "Owusu", "Boateng", "Asante", "Adjei"],
};
const nigeria = {
  first: ["Ada", "Chidi", "Amina", "Tunde", "Ngozi", "Femi", "Zainab", "Uche"],
  last: ["Okafor", "Adeyemi", "Bello", "Eze", "Balogun"],
};
const kenya = {
  first: ["Wanjiku", "Brian", "Achieng", "Kevin", "Wambui", "David", "Njeri", "Kamau"],
  last: ["Mwangi", "Otieno", "Njoroge", "Mutua", "Wekesa"],
};
const defaultNames = {
  first: ["Maya", "Noah", "Amara", "Leo", "Ivy", "Ethan", "Sofia", "Liam"],
  last: ["Morgan", "Patel", "Reed", "Brooks", "Taylor"],
};
const namesByCountry: Record<string, typeof defaultNames> = { GH: ghana, NG: nigeria, KE: kenya };

export const sampleContactCount = 40;
const lifecycleStages: Doc<"contacts">["lifecycleStage"][] = [
  "new_lead", "lead", "vip", "customer", "inactive", "at_risk", "customer", "new_lead",
];
const services: Record<string, string> = {
  beauty: "Hair consultation",
  real_estate: "Property viewing",
  home_services: "Service estimate",
  health: "Consultation",
};

export function sampleContact(country: string, industry: string | undefined, index: number, month: string) {
  const names = namesByCountry[country] ?? defaultNames;
  const firstName = names.first[index % names.first.length];
  const lastName = names.last[Math.floor(index / names.first.length)];
  const status = index < 28 ? "granted" : index < 34 ? "service_only" : index < 38 ? "unknown" : "do_not_message";
  const preferredService = (industry && services[industry]) || "Consultation";
  return {
    firstName, lastName, preferredService,
    whatsapp: "yes", sms: "yes", isSample: true,
    lifecycleStage: lifecycleStages[index % lifecycleStages.length],
    leadTemperature: index === 0 ? "hot" : index === 2 ? "warm" : undefined,
    birthday: index < 5 ? `${month}-${String(3 + index * 3).padStart(2, "0")}` : undefined,
    consent: { status, source: "sample" },
  } satisfies Partial<Doc<"contacts">>;
}

export function* samplePhones(country: string) {
  // NANPA reserves 555-0100 through 555-0199 as non-working fictional numbers.
  if (country === "GB") {
    // Ofcom reserves the London 020 7946 0000–0999 range for drama.
    for (let line = 0; line < 1_000; line++) yield `+44207946${String(line).padStart(4, "0")}`;
  }
  const areas = country === "CA" ? ["416", "604", "514"] : ["202", "212", "415", "312", "617"];
  for (const area of areas) {
    for (let line = 100; line <= 199; line++) yield `+1${area}5550${line}`;
  }
}

type ThreadFixture = {
  channel: "whatsapp" | "sms";
  ageMinutes: number;
  inbound: string;
  reply?: string;
  status?: Doc<"conversations">["status"];
  followUp?: boolean;
};

export const sampleThreads: ThreadFixture[] = [
  { channel: "whatsapp", ageMinutes: 6, inbound: "Hi! Do you have any appointments available this Friday?" },
  { channel: "whatsapp", ageMinutes: 28, inbound: "Can you share your availability this week?", reply: "I have an opening at 10 a.m. on Thursday. Does that work?" },
  { channel: "sms", ageMinutes: 95, inbound: "Could you call me back about the estimate?", followUp: true },
  { channel: "whatsapp", ageMinutes: 180, inbound: "Yes, please book me for Saturday morning.", reply: "You’re booked for Saturday at 11 a.m. See you then!", status: "converted" },
  { channel: "sms", ageMinutes: 360, inbound: "Thanks, that answers my question!", reply: "Happy to help. Reach out any time.", status: "closed" },
  { channel: "whatsapp", ageMinutes: 660, inbound: "How much is an initial consultation?" },
  { channel: "sms", ageMinutes: 850, inbound: "Is the offer still available?", reply: "Yes, it’s available through the weekend." },
  { channel: "whatsapp", ageMinutes: 1_560, inbound: "Can I bring someone along to my appointment?", reply: "Of course, we look forward to seeing you both." },
];