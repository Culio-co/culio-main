import { useId } from "react"

import { cn } from "@/lib/utils"

// Filled glyphs for the settings sections. These paths match the standalone traces in public/assets/icons/settings.
const settingsIconPaths = {
  location:
    "M5.87 16.8A8.67 8.67 0 1 1 18.13 16.8L13.59 21.34A2.25 2.25 0 0 1 10.41 21.34Z" +
    "M12 7.09A3.58 3.58 0 1 0 12 14.25A3.58 3.58 0 1 0 12 7.09Z",
  store:
    "M5.06 3.04H18.94Q20.14 3.04 20.48 3.98L21.96 8.07A2.73 2.73 0 0 1 17 10.3A2.9 2.9 0 0 1 12 10.3A2.9 2.9 0 0 1 7 10.3A2.73 2.73 0 0 1 2.04 8.07L3.52 3.98Q3.86 3.04 5.06 3.04Z" +
    "M3.38 12.26A3.48 3.48 0 0 0 7.02 11.5A3.65 3.65 0 0 0 12 11.49A3.65 3.65 0 0 0 16.98 11.5A3.48 3.48 0 0 0 20.62 12.26V19.06A1.9 1.9 0 0 1 18.72 20.96H5.28A1.9 1.9 0 0 1 3.38 19.06Z" +
    "M8.19 16.89H15.81A0.65 0.65 0 0 1 15.81 18.19H8.19A0.65 0.65 0 0 1 8.19 16.89Z",
  messaging:
    "M2.94 16A9.9 9.9 0 1 1 7.7 20.9C6.3 21.5 4.6 21.5 3.3 21.2Q2 20.9 2.45 19.9C3.05 18.9 3.2 17.3 2.94 16Z" +
    "M11.58 8Q12 7.25 12.42 8Q13.3 10.7 16 11.58Q16.75 12 16 12.42Q13.3 13.3 12.42 16Q12 16.75 11.58 16Q10.7 13.3 8 12.42Q7.25 12 8 11.58Q10.7 10.7 11.58 8Z",
  consent:
    "M12 2C16 2 19 2.75 20.3 3.75Q21.13 4.4 21.13 6.3V11.8C21.13 16.1 17.6 19.4 13.25 21.6Q12 22.2 10.75 21.6C6.4 19.4 2.87 16.1 2.87 11.8V6.3Q2.87 4.4 3.7 3.75C5 2.75 8 2 12 2Z" +
    "M8.67 10.24H15.33A0.875 0.875 0 0 1 15.33 11.99H8.67A0.875 0.875 0 0 1 8.67 10.24Z",
  profile:
    "M2 12A10 10 0 1 0 22 12A10 10 0 1 0 2 12Z" +
    "M5.5 16.84A8.1 8.1 0 1 1 18.5 16.84A8.86 8.86 0 0 0 5.5 16.84Z" +
    "M12 5.74A3.48 3.48 0 1 0 12 12.7A3.48 3.48 0 1 0 12 5.74Z",
  notifications:
    "M4.4 9.6A7.6 7.6 0 0 1 19.6 9.6V12C19.6 12.9 19.9 13.5 20.5 14.1L21 14.6Q21.54 15.2 21.54 16.2V16.9A1.8 1.8 0 0 1 19.74 18.7H4.26A1.8 1.8 0 0 1 2.46 16.9V16.2Q2.46 15.2 3 14.6L3.5 14.1C4.1 13.5 4.4 12.9 4.4 12Z" +
    "M8.15 19.88H15.85A4.55 4.55 0 0 1 8.15 19.88Z",
  security:
    "M3.25 12.1C3.25 9.2 4.1 8.16 6.64 8.16V7.36A5.36 5.36 0 0 1 17.36 7.36V8.16C19.9 8.16 20.75 9.2 20.75 12.1V18.06C20.75 20.86 19.6 22 16.8 22H7.2C4.4 22 3.25 20.86 3.25 18.06Z" +
    "M8.43 8.16V7.36A3.57 3.57 0 0 1 15.57 7.36V8.16Z" +
    "M7.04 16.15A4.87 4.87 0 0 1 16.78 16.15A0.76 0.76 0 0 1 15.26 16.15A3.35 3.35 0 0 0 8.56 16.15A0.76 0.76 0 0 1 7.04 16.15Z" +
    "M9.54 17.85V15.62A2.01 2.01 0 0 1 13.56 15.62A0.76 0.76 0 0 1 12.04 15.62A0.49 0.49 0 0 0 11.06 15.62V17.85A0.76 0.76 0 0 1 9.54 17.85Z" +
    "M12.04 17.76A0.76 0.76 0 0 1 13.56 17.76V18.1A0.76 0.76 0 0 1 12.04 18.1Z",
  customFields:
    "M4.5 7.61H6.49A.6 .6 0 0 1 7.09 8.21V15.79A.6 .6 0 0 1 6.49 16.39H4.5C2.45 16.39 2 15.5 2 13.5V10.5C2 8.5 2.45 7.61 4.5 7.61Z" +
    "M8.32 6.3Q8.32 5.3 7.77 5.3A.92 .92 0 1 1 7.96 3.85Q9.2 4.45 10.43 3.85A.92 .92 0 1 1 10.62 5.3Q10.07 5.3 10.07 6.3V17.7Q10.07 18.7 10.62 18.7A.92 .92 0 1 1 10.43 20.15Q9.2 19.55 7.96 20.15A.92 .92 0 1 1 7.77 18.7Q8.32 18.7 8.32 17.7Z" +
    "M11.9 7.61H19.4C21.5 7.61 22 8.5 22 10.5V13.5C22 15.5 21.5 16.39 19.4 16.39H11.9A.6 .6 0 0 1 11.3 15.79V8.21A.6 .6 0 0 1 11.9 7.61Z",
} as const

// Glyphs with a cut-out drawn as round-capped strokes: the strokes are masked out of the base shape,
// and any drawn strokes sit inside the gap the mask leaves.
// The two arrows of the sync badge on the Data icon.
const dataSync = "M11.6 15.05L12.53 16.46A3.66 3.66 0 0 1 19.22 15.64M20.5 19.89L19.57 18.48A3.66 3.66 0 0 1 12.88 19.3"

const maskedSettingsIcons = {
  data: {
    base:
      "M2.43 5.6C2.43 3.2 6.1 2 10.63 2C15.17 2 18.84 3.2 18.84 5.6V10.73A8.21 3.02 0 0 1 2.43 10.73Z" +
      "M4.23 5.63C5.53 4.4 7.33 3.72 10.63 3.72C13.93 3.72 15.73 4.4 17.04 5.63C15.73 6.86 13.93 7.54 10.63 7.54C7.33 7.54 5.53 6.86 4.23 5.63Z" +
      "M5.89 11.68L7.61 12.04A0.72 0.72 0 0 0 7.91 10.62L6.19 10.26A0.72 0.72 0 0 0 5.89 11.68Z" +
      "M2.43 13.64A8.9 2.95 0 0 0 18.84 13.64V18.55A8.21 3.5 0 0 1 2.43 18.55Z" +
      "M5.89 18.09L7.63 18.56A0.75 0.75 0 0 0 8.01 17.11L6.27 16.64A0.75 0.75 0 0 0 5.89 18.09Z",
    cut: dataSync,
    cutWidth: 4.48,
    cutCircle: [16.05, 17.47, 3.66],
    stroke: { d: dataSync, width: 1.78 },
  },
  api: {
    base:
      "M10.6 2C14.6 2 17.6 4.6 18.6 7.9C19 9.3 19.1 10.1 19.7 10.9L21.25 12.95Q21.95 13.9 21 14.5L20.4 14.9Q19.6 15.3 19.5 16.2V17.4C19.35 18.6 18.3 19.95 16.3 20.2Q15.4 20.3 15.4 21V20.9Q15.4 22 14.3 22H6.95Q5.77 22 5.77 20.8V19.2Q5.77 18.65 6.3 18.68L6.9 18.85Q7.15 18.95 7.3 19.05C7.9 19 8 18 7.3 17.6C4.2 16 2.4 13.5 2.44 10C2.5 5.3 6.2 2 10.6 2Z",
    cut: "M7.3 9.2L5.95 10.6L7.3 12M13.94 9.2L15.3 10.6L13.94 12M11.92 8.3L9.6 12.95",
    cutWidth: 1.5,
  },
} satisfies Record<string, MaskedGlyph>

type MaskedGlyph = {
  base: string
  cut: string
  cutWidth: number
  cutCircle?: [number, number, number]
  stroke?: { d: string; width: number }
}

export type SettingsIconProps = { className?: string; stroke?: number }

function settingsIcon(name: keyof typeof settingsIconPaths) {
  function SettingsIcon({ className }: SettingsIconProps) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="currentColor"
        className={cn("block shrink-0", className)}
      >
        <path d={settingsIconPaths[name]} fillRule="evenodd" />
      </svg>
    )
  }
  return SettingsIcon
}

function maskedSettingsIcon(name: keyof typeof maskedSettingsIcons) {
  const glyph: MaskedGlyph = maskedSettingsIcons[name]
  function SettingsIcon({ className }: SettingsIconProps) {
    const maskId = `settings-icon-${useId().replace(/[^\w-]/g, "")}`
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="currentColor"
        className={cn("block shrink-0", className)}
      >
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="white" />
          {glyph.cutCircle && (
            <circle cx={glyph.cutCircle[0]} cy={glyph.cutCircle[1]} r={glyph.cutCircle[2]} fill="black" />
          )}
          <path
            d={glyph.cut}
            fill="none"
            stroke="black"
            strokeWidth={glyph.cutWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </mask>
        <path d={glyph.base} fillRule="evenodd" mask={`url(#${maskId})`} />
        {glyph.stroke && (
          <path
            d={glyph.stroke.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={glyph.stroke.width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    )
  }
  return SettingsIcon
}

export const IconSettingsLocation = settingsIcon("location")
export const IconSettingsStore = settingsIcon("store")
export const IconSettingsMessaging = settingsIcon("messaging")
export const IconSettingsConsent = settingsIcon("consent")
export const IconSettingsProfile = settingsIcon("profile")
export const IconSettingsNotifications = settingsIcon("notifications")
export const IconSettingsSecurity = settingsIcon("security")
export const IconSettingsCustomFields = settingsIcon("customFields")
export const IconSettingsData = maskedSettingsIcon("data")
export const IconSettingsApi = maskedSettingsIcon("api")
