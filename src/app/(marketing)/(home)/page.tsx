import { Hero } from "@/sections/hero"
import { GetStarted } from "@/sections/get-started"
import { Integrations } from "@/sections/integrations"

const HomePage = () => {
  return (
    <div className="w-screen overflow-x-hidden">
      <Hero />
      <Integrations />
      <GetStarted />
    </div>
  )
}

export default HomePage
