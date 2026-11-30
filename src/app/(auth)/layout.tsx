import type { ReactNode } from "react";

import { MarketingThemeShell } from "@/components/common/marketing-theme-toggle";

// Auth pages follow the theme picked in the marketing footer: the shell adds the `dark` class.
export default function AuthLayout({ children }: { children: ReactNode }) {
    return <MarketingThemeShell>{children}</MarketingThemeShell>;
}
