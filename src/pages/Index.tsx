import { Link } from "react-router-dom";
import { BarChart3, Target, AlertTriangle, Layers, PoundSterling, Shield, Search, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const steps = [
  {
    icon: MapPin,
    title: "Gather lots from your area",
    description: "We pull thousands of possible auction lots for your chosen location and price range.",
  },
  {
    icon: Target,
    title: "Deep analysis and comparison",
    description: "Each lot is analysed and compared using planning and local data so you see what really stacks up.",
  },
  {
    icon: BarChart3,
    title: "Your best 3, ready to dig deeper",
    description: "You get the top three picks, with tools for in-depth financial analysis and comparison.",
  },
];

const features = [
  { icon: Search, title: "Location Search", desc: "Search auction properties by borough, town, or postcode and get real-time results from auctionhouse.co.uk." },
  { icon: Shield, title: "Planning Permission Rating", desc: "See how often planning applications are approved near each property so you can spot areas where extensions and changes are more likely to get the green light." },
  { icon: Layers, title: "Image & Floor Plan Scraping", desc: "Automatically scrapes all property images and floor plans from the listing pages." },
  { icon: PoundSterling, title: "Price-Filtered Results", desc: "Filter by min/max guide price to find properties that match your investment budget." },
];

export default function Index() {
  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden border-b bg-secondary/40 py-20 md:py-28 lg:py-32">
        <div className="container relative z-10 max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border bg-background/80 px-4 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur">
            <AlertTriangle className="h-3 w-3" />
            Estimates only — not financial advice
          </div>
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight md:text-5xl lg:text-6xl">
            Bid smarter, renovate with <span className="text-gradient">confidence</span>.
          </h1>
          <div className="mt-8">
            <Button size="lg" asChild>
              <Link to="/search">
                <Search className="mr-1 h-4 w-4" />
                Search Locations
              </Link>
            </Button>
          </div>
        </div>
        <div className="pointer-events-none absolute -top-32 right-0 h-[420px] w-[420px] rounded-full bg-primary/10 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 h-[300px] w-[300px] rounded-full bg-accent/8 blur-[100px]" />
      </section>

      {/* How it works */}
      <section className="py-16 md:py-20">
        <div className="container max-w-4xl">
          <h2 className="text-center font-display text-2xl font-semibold md:text-3xl">
            How it works
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3 md:mt-12">
            {steps.map((s, i) => (
              <Card key={i} className="relative border-none bg-secondary/50 shadow-none">
                <CardContent className="pt-8 pb-6 text-center">
                  <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <s.icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    Step {i + 1}
                  </span>
                  <h3 className="mt-2 font-display text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="border-t bg-secondary/20 py-16 md:py-20">
        <div className="container max-w-4xl">
          <h2 className="text-center font-display text-2xl font-semibold md:text-3xl">
            Built for auction investors
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {features.map((f, i) => (
              <div key={i} className="flex gap-4 rounded-lg border bg-card p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <f.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">{f.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Data sources */}
      <section className="py-16 md:py-20">
        <div className="container max-w-2xl text-center">
          <h2 className="font-display text-xl font-semibold md:text-2xl">Data Sources</h2>
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
            LotLens connects to <strong>live data sources</strong>: property listings from auctionhouse.co.uk;
            planning permission data from <strong>Ibex</strong> (all UK local authorities); sold-price and rental stats from <strong>landPropertyData</strong> and <strong>rent_stats</strong> (ONS); and postcode lookups via <strong>postcodes.io</strong>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {["auctionhouse.co.uk", "Ibex", "landPropertyData", "rent_stats (ONS)", "postcodes.io", "Property Images", "Floor Plans"].map((s) => (
              <span key={s} className="rounded-full border bg-secondary/50 px-3 py-1 text-xs font-medium text-muted-foreground">
                {s}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-secondary/30 py-8">
        <div className="container max-w-4xl">
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <span className="font-display text-sm font-bold text-primary">
              Lot<span className="text-accent">Lens</span>
            </span>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <Link to="/search" className="hover:text-foreground transition-colors">Search</Link>
              <Link to="/saved" className="hover:text-foreground transition-colors">Favourites</Link>
            </div>
            <p className="text-[10px] text-muted-foreground">
              © {new Date().getFullYear()} LotLens · Estimates only — not financial advice
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}
