import { SectionGap } from "@/components/common/section-gap"
import { SlashSeparator } from "@/components/common/slash-separator"
import Cta from "@/sections/cta"
import Hero from "@/sections/hero"
import HowItWorks from "@/sections/how-it-works"

const HomePage = () => {
  return (
    <div className="w-screen overflow-x-hidden">
      <SlashSeparator />
      <Hero />
      <SectionGap />
      <HowItWorks />
      <SectionGap />
      <Cta />
    </div>
  )
}

export default HomePage
