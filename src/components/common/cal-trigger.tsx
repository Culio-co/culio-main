import { CULIO_BOOKING_PATH } from "@/constants";
import { getCalApi } from "@calcom/embed-react";
import { ReactNode, useEffect } from "react";

type CalEmbed = Awaited<ReturnType<typeof getCalApi>>;

function showCulioSetupBooking(cal: CalEmbed) {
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

export async function openCulioSetupBooking() {
    showCulioSetupBooking(await getCalApi({ namespace: "setup" }));
}

export function openCulioSetupBookingWhenVisible() {
    return new Promise<void>((resolve, reject) => {
        let cal: CalEmbed | undefined;
        let settled = false;
        const observer = new MutationObserver(checkModal);
        const timeout = window.setTimeout(failed, 15_000);

        function finish(error?: Error) {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            observer.disconnect();
            if (error) reject(error);
            else resolve();
        }

        function checkModal() {
            const modal = cal?.instance?.modalBox;
            if (modal?.isConnected && getComputedStyle(modal).visibility === "visible") finish();
        }

        function failed() {
            finish(new Error("Couldn’t open the booking calendar. Please try again."));
        }

        void getCalApi({ namespace: "setup" }).then((api) => {
            if (settled) return;
            cal = api;
            // The dialog has its own loader once it becomes visible.
            observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ["state"] });
            showCulioSetupBooking(cal);
            checkModal();
        }).catch(failed);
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
