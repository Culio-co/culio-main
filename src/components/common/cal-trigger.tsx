import { CULIO_BOOKING_PATH } from "@/constants";
import { getCalApi } from "@calcom/embed-react";
import { ReactNode, useEffect } from "react";

export async function openCulioSetupBooking() {
    const cal = await getCalApi({ namespace: "setup" });

    cal("ui", {
        theme: "light",
        cssVarsPerTheme: {
            light: { "cal-brand": "#FF5400" },
            dark: { "cal-brand": "#FF5400" },
        },
        hideEventTypeDetails: false,
        layout: "month_view",
    });
    cal("modal", {
        calLink: CULIO_BOOKING_PATH,
        config: {
            layout: "month_view",
            theme: "light",
            useSlotsViewOnSmallScreen: "true",
        },
    });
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
            data-cal-link={CULIO_BOOKING_PATH}
            data-cal-origin="https://cal.com"
            data-cal-config={
                '{"layout":"month_view","useSlotsViewOnSmallScreen":"true",'
                + '"theme":"light","overlayCalendar":true}'
            }
        >
            {children}
        </div>
    );
}
