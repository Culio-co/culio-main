import { MetaPixel } from "@/components/common/meta-pixel"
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
      <MetaPixel />
      <Hero />
      <Industries />
      <HowItWorks />
      <Features />
      <Integrations />
      <Testimonials />
      <HomeFaq />
      <GetStarted />
    </div>
  )
}

export default HomePage
