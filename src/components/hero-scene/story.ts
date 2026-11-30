import {
    IconBrandInstagram,
    IconBrandWhatsapp,
    IconCalendarCheck,
    IconMessage,
    IconQrcode,
    IconWorld,
    type TablerIcon,
} from "@tabler/icons-react";

export type HeroGoal = "Promo" | "Winback" | "Reminder" | "Enquiry";
export type ChannelId = "whatsapp" | "sms" | "instagram" | "website" | "qr" | "calendar";

export const TILE = 34;
/** Half-width of the plinth the hub stands on; every pipe leaves from its edge. */
export const PLINTH = 92;

/** Channels around the hub: a tile on the floor, and a pipe that leaves the plinth and turns once. */
export const CHANNELS: Record<ChannelId, { name: string; x: number; y: number; Icon: TablerIcon; pipe: [number, number][] }> = {
    whatsapp: { name: "WhatsApp", x: -275, y: 10, Icon: IconBrandWhatsapp, pipe: [[-PLINTH, 10], [-275 + TILE, 10]] },
    sms: { name: "SMS", x: 10, y: -275, Icon: IconMessage, pipe: [[10, -PLINTH], [10, -275 + TILE]] },
    instagram: { name: "Instagram", x: -160, y: 205, Icon: IconBrandInstagram, pipe: [[-45, PLINTH], [-45, 140], [-160, 140], [-160, 205 - TILE]] },
    website: { name: "Website", x: 205, y: -160, Icon: IconWorld, pipe: [[PLINTH, -45], [140, -45], [140, -160], [205 - TILE, -160]] },
    qr: { name: "QR code", x: 95, y: 265, Icon: IconQrcode, pipe: [[35, PLINTH], [35, 180], [95, 180], [95, 265 - TILE]] },
    calendar: { name: "Calendar", x: 265, y: 95, Icon: IconCalendarCheck, pipe: [[PLINTH, 35], [180, 35], [180, 95], [265 - TILE, 95]] },
};

export const CHANNEL_IDS = Object.keys(CHANNELS) as ChannelId[];

/** Which way the step's message travels along its pipe. */
export type Flow = "out" | "in";

export type Card = { channel: ChannelId; flow: Flow; tag: string; title: string; meta: string } & (
    | { kind: "send"; message: string; total: number; audience: string; segment: string }
    | { kind: "chat"; from: string; incoming: string; reply?: string }
    | { kind: "booked"; day: number; slot: string; end: string; who: string; service: string; note: string }
);

/** Three cards per goal: what goes out or comes in, what the customer says, and what lands on the calendar. */
export function story(goal: HeroGoal, business: string): Card[] {
    switch (goal) {
        case "Promo":
            return [
                { kind: "send", channel: "sms", flow: "out", tag: "1 new", title: business, meta: "Promo · SMS", message: "Rainy day in Accra? 20% off, today only.", total: 832, audience: "contacts", segment: "All opted-in" },
                { kind: "chat", channel: "sms", flow: "in", tag: "1 reply", title: "Kofi Mensah", meta: "SMS", from: "KM", incoming: "On my way!", reply: "See you soon, Kofi." },
                { kind: "booked", channel: "calendar", flow: "out", tag: "Visit", title: "Visit logged", meta: "Today", day: 4, slot: "14:30", end: "15:00", who: "Kofi", service: "Walk-in", note: "Promo redeemed in store" },
            ];
        case "Reminder":
            return [
                { kind: "send", channel: "whatsapp", flow: "out", tag: "18 sent", title: business, meta: "Reminder", message: "Your appointment is tomorrow at 10:00.", total: 18, audience: "bookings", segment: "Booked for Fri" },
                { kind: "chat", channel: "whatsapp", flow: "in", tag: "1 reply", title: "Esi Owusu", meta: "WhatsApp", from: "EO", incoming: "YES", reply: "Great, see you then!" },
                { kind: "booked", channel: "calendar", flow: "out", tag: "Confirmed", title: "Confirmed", meta: "Fri", day: 4, slot: "10:00", end: "11:00", who: "Esi", service: "Gel nails", note: "17 of 18 confirmed" },
            ];
        case "Enquiry":
            return [
                { kind: "chat", channel: "qr", flow: "in", tag: "New lead", title: "New enquiry", meta: "QR code", from: "YB", incoming: "Do you do braids on Saturday?" },
                { kind: "chat", channel: "whatsapp", flow: "out", tag: "Replied in 4s", title: "Culio agent", meta: "WhatsApp", from: "YB", incoming: "Do you do braids on Saturday?", reply: "Yes! 10:00 or 14:00?" },
                { kind: "booked", channel: "calendar", flow: "out", tag: "Booked", title: "Booked", meta: "Sat", day: 5, slot: "14:00", end: "16:00", who: "Yaw", service: "Braids", note: "Lead converted" },
            ];
        default:
            return [
                { kind: "send", channel: "whatsapp", flow: "out", tag: "124 sent", title: business, meta: "Winback", message: "Hi Ama, we miss you! 15% off your next visit.", total: 124, audience: "customers", segment: "Inactive 60+ days" },
                { kind: "chat", channel: "whatsapp", flow: "in", tag: "1 reply", title: "Ama Boateng", meta: "WhatsApp", from: "AB", incoming: "Can I come Saturday?", reply: "Yes! 10:00 works." },
                { kind: "booked", channel: "calendar", flow: "out", tag: "Booked", title: "Booked", meta: "Sat", day: 5, slot: "10:00", end: "11:00", who: "Ama", service: "Silk press", note: "Reminder set for Fri 18:00" },
            ];
    }
}
