# Culio design decisions

## Orange bevel buttons

User-approved reference: the orange “Use Email & Password” button, supplied November 2, 2026.

Use the shared Button with variant="bevel" for this recurring style. It has a warm orange face, rounded corners, a fine darker orange rim, a bright white inset top highlight, subtle side and bottom highlights, and white sentence-case sans-serif text. The finish should feel gently raised, without a heavy drop shadow or glossy central stripe. Preserve a visible keyboard focus indicator and a pressed state.

The variant is defined in src/components/ui/button.tsx; its shared surface styling is in src/app/globals.css. The signup email and create-account buttons use it. Other existing buttons retain their current style until requested.

Press interaction: move down 2px and scale to 98.5% over 120ms, with an inset pressed shadow; release returns smoothly. Respect reduced-motion preferences. The signup email button reveals the email/password form; account creation is not connected yet.

Avoid click flashes: animate only the transform, retain the orange gradient and inset highlight while pressed, and disable the browser tap highlight. Do not transition the button background or shadows.
