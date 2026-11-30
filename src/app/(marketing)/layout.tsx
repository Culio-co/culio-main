import Footer from "@/sections/footer";
import Navigation from "@/sections/navigation";
import { ConsentManager } from "@/components/common/consent-manager";
import LenisWrapper from "@/components/common/lenis-wrapper";
import { MarketingThemeShell } from "@/components/common/marketing-theme-toggle";

const MainLayout = ({ children }: { children: React.ReactNode }) => {
    return (
        <MarketingThemeShell>
            <Navigation />
            <main className="min-h-[calc(100vh-96px)] md:min-h-[calc(100vh-112px)]">
                <LenisWrapper>
                    <ConsentManager>{children}</ConsentManager>
                </LenisWrapper>
            </main>
            <Footer />
        </MarketingThemeShell>
    );
};

export default MainLayout;
