import { Footer, MarketingNavbar } from "@/components/layout/MarketingNavbar";
import { Hero } from "@/components/landing/Hero";
import { CtaBand, Faq, Features, HowItWorks, Privacy } from "@/components/landing/Sections";

export default function LandingPage() {
  return (
    <>
      <MarketingNavbar />
      <main>
        <Hero />
        <HowItWorks />
        <Features />
        <Privacy />
        <Faq />
        <CtaBand />
      </main>
      <Footer />
    </>
  );
}
