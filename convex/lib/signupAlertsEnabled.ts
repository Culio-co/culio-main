// Fail closed: only the confirmed production deployment may send signup alerts.
export function signupAlertsEnabled() {
    return process.env.SIGNUP_ALERTS_ENABLED === "true"
        && process.env.CONVEX_CLOUD_URL === "https://useful-elk-304.convex.cloud";
}
