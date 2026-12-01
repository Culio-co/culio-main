import { MarketingPricing } from "@/components/marketing/marketing-pricing"
import { Features } from "@/sections/features"
import { GetStarted } from "@/sections/get-started"
import { Hero } from "@/sections/hero"
import { HomeFaq } from "@/sections/home-faq"
import { HowItWorks } from "@/sections/how-it-works"
import { Industries } from "@/sections/industries"
import { Integrations } from "@/sections/integrations"
import { Testimonials } from "@/sections/testimonials"

const HomePage = () => {
  return (
    <div className="w-screen overflow-x-clip">
      <Hero />
      <Industries />
      <HowItWorks />
      <Features />
      <Integrations />
      <Testimonials />
      <MarketingPricing embedded />
      <HomeFaq />
      <GetStarted />
    </div>
  )
}

export default HomePage
