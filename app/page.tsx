import Closing from "./components/Closing";
import Hero from "./components/Hero";
import Navigation from "./components/Navigation";
import Story from "./components/Story";
import Toolbox from "./components/Toolbox";
import WhatIDo from "./components/WhatIDo";
import Work from "./components/Work";

// Reading order: who (hero) → why (story) → what (about) → proof (work) →
// tools (skills) → where next (notes).
export default function Home() {
    return (
        <main className="relative min-h-screen bg-slate-ink">
            <Navigation />
            <Hero />
            <Story />
            <WhatIDo />
            <Work />
            <Toolbox />
            <Closing />
        </main>
    );
}
