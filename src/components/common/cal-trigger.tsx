import { getCalApi } from "@calcom/embed-react";
import { ReactNode, useEffect } from "react";

const CULIO_BOOKING_LINK = "bhyte-lwy0r0/30min";
const CULIO_SETUP_BOOKING_LINK = "culio/30min";

export async function openCulioSetupBooking() {
    const cal = await getCalApi({ namespace: "setup" });
    cal("ui", { theme: "light", cssVarsPerTheme: { light: { "cal-brand": "#FF5400" }, dark: { "cal-brand": "#FF5400" } }, hideEventTypeDetails: false, layout: "month_view" });
    cal("modal", { calLink: CULIO_SETUP_BOOKING_LINK, config: { layout: "month_view", theme: "light", useSlotsViewOnSmallScreen: "true" } });
}

export default function CalTrigger({ children }: { children: ReactNode }) {
    useEffect(() => {
        (async function () {
            const cal = await getCalApi({ "namespace": "demo" });
            cal("ui", {
                "theme": "light",
                "cssVarsPerTheme": {
                    "light": { "cal-brand": "#FF5400" },
                    "dark": { "cal-brand": "#FF5400" }
                },
                "hideEventTypeDetails": false,
                "layout": "month_view"
            });
        })();
    }, [])

    return (
        <div
            data-cal-namespace="demo"
            data-cal-link={CULIO_BOOKING_LINK}
            data-cal-origin="https://cal.com"
            data-cal-config='{"layout":"month_view","useSlotsViewOnSmallScreen":"true","theme":"light","overlayCalendar":true}'
        >
            {children}
        </div>
    );
}
