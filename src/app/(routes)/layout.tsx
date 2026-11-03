import Footer from "@/sections/footer";
import Navigation from "@/sections/navigation";
import NavigationMobile from "@/sections/navigation-mobile";
import { ConsentManager } from "@/components/common/consent-manager";
import LenisWrapper from "@/components/common/lenis-wrapper";

const MainLayout = ({ children }: { children: React.ReactNode }) => {
    return (
        <>
        <Navigation />
        <NavigationMobile />
        <main className="min-h-[calc(100vh-96px)] md:min-h-[calc(100vh-112px)]">
        <LenisWrapper>
            <ConsentManager>
                {children}
            </ConsentManager>
        </LenisWrapper>
        </main>
        <Footer />
        </>
    );
};

export default MainLayout;
