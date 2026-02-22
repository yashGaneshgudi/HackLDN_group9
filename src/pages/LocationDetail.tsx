import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Trophy,
  MapPin,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Image as ImageIcon,
  Layers,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  TrendingUp,
  Loader2,
  Home,
  Heart,
  PoundSterling,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { cn, formatDisplayPrice } from "@/lib/utils";
import type { SearchListing } from "@/services/api";
import { fetchAreaPrices, fetchRentStats, type AreaPricesResponse, type RentStatsResponse, type PlanningBreakdownResponse } from "@/services/api";
import { isFavourited, toggleFavourite } from "@/services/favourites";
import PlanningBreakdownChart from "@/components/PlanningBreakdownChart";
import { generatePropertyPDF } from "@/services/pdfExport";

function formatGBP(n: number): string {
  return "£" + n.toLocaleString("en-GB");
}

export default function LocationDetail() {
  const location = useLocation();
  const navigate = useNavigate();
  const listing = location.state?.listing as SearchListing | undefined;

  const [imageIndex, setImageIndex] = useState(0);
  const [showFloorPlan, setShowFloorPlan] = useState(false);
  const [areaPrices, setAreaPrices] = useState<AreaPricesResponse | null>(null);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [rentStats, setRentStats] = useState<RentStatsResponse | null>(null);
  const [rentLoading, setRentLoading] = useState(false);
  const [planningData, setPlanningData] = useState<PlanningBreakdownResponse | null>(null);
  const [selectedBedType, setSelectedBedType] = useState<string | null>(null);
  const [faved, setFaved] = useState(() => listing ? isFavourited(listing) : false);

  useEffect(() => {
    if (!listing?.postcode) return;
    setPricesLoading(true);
    fetchAreaPrices(listing.postcode)
      .then(setAreaPrices)
      .catch(() => setAreaPrices(null))
      .finally(() => setPricesLoading(false));
    setRentLoading(true);
    fetchRentStats(listing.postcode)
      .then(setRentStats)
      .catch(() => setRentStats(null))
      .finally(() => setRentLoading(false));
  }, [listing?.postcode]);

  if (!listing) {
    return (
      <main className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="py-16 text-center">
          <MapPin className="mx-auto h-12 w-12 text-muted-foreground/30" />
          <p className="mt-4 text-lg font-medium">No listing data available</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Navigate here by selecting a property from the search results.
          </p>
          <Button variant="outline" className="mt-6 gap-2" onClick={() => navigate("/search")}>
            <ArrowLeft className="h-4 w-4" />
            Back to Search
          </Button>
        </div>
      </main>
    );
  }

  const rating = listing.planningRating;
  const hasImages = listing.images.length > 0;
  const hasFloorPlans = listing.floorPlans.length > 0;

  const ratingColor =
    rating.percentage === null
      ? "text-muted-foreground"
      : rating.percentage >= 75
      ? "text-green-600"
      : rating.percentage >= 50
      ? "text-amber-600"
      : "text-red-600";

  const ratingBg =
    rating.percentage === null
      ? "bg-muted/30"
      : rating.percentage >= 75
      ? "bg-green-50"
      : rating.percentage >= 50
      ? "bg-amber-50"
      : "bg-red-50";

  const rankBadge =
    listing.rank === 1
      ? { label: "1st", variant: "default" as const }
      : listing.rank === 2
      ? { label: "2nd", variant: "secondary" as const }
      : { label: `#${listing.rank}`, variant: "outline" as const };

  const prevImage = () =>
    setImageIndex((i) => (i > 0 ? i - 1 : listing.images.length - 1));
  const nextImage = () =>
    setImageIndex((i) => (i < listing.images.length - 1 ? i + 1 : 0));

  const guideNumeric = listing.price
    ? parseInt(listing.price.replace(/[^0-9]/g, ""), 10) || null
    : null;

  const monthlyRent = rentStats?.mean ?? rentStats?.median ?? null;
  const areaMedian = areaPrices?.medianPrice ?? null;

  const suggestedBid =
    guideNumeric != null
      ? (() => {
          const guide = Number(guideNumeric);
          if (!Number.isFinite(guide) || guide <= 0) return null;

          const signals: number[] = [];

          const rent = monthlyRent != null ? Number(monthlyRent) : NaN;
          if (Number.isFinite(rent) && rent > 0) {
            const yieldBased = (rent * 12) / 0.045;
            signals.push(Number(yieldBased));
          }

          const median = areaMedian != null ? Number(areaMedian) : NaN;
          if (Number.isFinite(median) && median > 0) {
            signals.push(Number(median) * 0.9);
          }

          signals.push(guide * 1.15);

          const sum = signals.reduce((s, v) => s + Number(v), 0);
          const avg = sum / signals.length;
          const floor = guide * 1.05;
          let bid = Math.max(avg, floor);
          bid = Math.round(bid / 500) * 500;

          // Only show if result is sane (within 50%–200% of guide); otherwise omit
          if (bid < guide * 0.5 || bid > guide * 2 || !Number.isFinite(bid)) return null;
          return bid;
        })()
      : null;

  return (
    <main className="px-4 pb-12 sm:px-6 lg:px-8">
      {/* Back + header in one compact row */}
      <div className="flex items-center gap-2 pt-2 pb-1">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1 text-muted-foreground hover:text-foreground h-7 px-2 shrink-0"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </Button>
        <Badge variant={rankBadge.variant} className="shrink-0 gap-1 text-xs px-2 py-0.5">
          {listing.rank <= 3 && <Trophy className="h-3 w-3" />}
          {rankBadge.label}
        </Badge>
        <h1 className="font-sans text-base font-bold sm:text-lg truncate min-w-0">
          {listing.postcode && listing.address
            ? listing.address.replace(new RegExp(",?\\s*" + listing.postcode.replace(/\s+/g, "\\s*") + "\\s*$", "i"), "").replace(/,\s*$/, "")
            : listing.address || "Unknown Address"}
        </h1>
        {listing.postcode && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
            <MapPin className="h-3 w-3" />
            {listing.postcode}
          </span>
        )}
      </div>

      {/* Two-column: Images left, Price breakdown right */}
      <div className="flex flex-col lg:flex-row gap-4 mb-6">
        {/* Left column: images + blurry button */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* Image Gallery */}
          {hasImages && (
            <div className="rounded-lg border overflow-hidden">
              <div className="flex items-center justify-between px-4 pt-4 pb-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Property Images ({listing.images.length})
                </p>
                {hasFloorPlans && (
                  <Button
                    variant={showFloorPlan ? "default" : "outline"}
                    size="sm"
                    className="gap-1 text-xs h-7"
                    onClick={() => setShowFloorPlan(!showFloorPlan)}
                  >
                    <Layers className="h-3 w-3" />
                    {showFloorPlan ? "Show Photos" : "Floor Plan"}
                  </Button>
                )}
              </div>

              {showFloorPlan && hasFloorPlans ? (
                <div className="flex justify-center bg-white p-4">
                  <img
                    src={listing.floorPlans[0].data}
                    alt="Floor plan"
                    className="max-h-[32rem] rounded object-contain"
                  />
                </div>
              ) : (
                <div className="relative">
                  <div className="bg-secondary/20">
                    <img
                      src={listing.images[imageIndex]?.data}
                      alt={`Property image ${imageIndex + 1}`}
                      className="mx-auto max-h-[28rem] w-full object-contain"
                    />
                  </div>
                  {listing.images.length > 1 && (
                    <>
                      <button
                        onClick={prevImage}
                        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow-md backdrop-blur-sm hover:bg-background"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        onClick={nextImage}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow-md backdrop-blur-sm hover:bg-background"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-background/80 px-2.5 py-1 text-[10px] font-medium backdrop-blur-sm">
                        {imageIndex + 1} / {listing.images.length}
                      </div>
                    </>
                  )}
                </div>
              )}

              {listing.images.length > 1 && !showFloorPlan && (
                <div className="flex gap-1.5 overflow-x-auto p-3">
                  {listing.images.map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setImageIndex(i)}
                      className={cn(
                        "h-14 w-14 shrink-0 overflow-hidden rounded border-2 transition-all",
                        i === imageIndex
                          ? "ring-2 ring-primary border-primary"
                          : "border-transparent hover:border-primary/40 opacity-60 hover:opacity-100"
                      )}
                    >
                      <img src={img.data} alt={`Thumbnail ${i + 1}`} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Floor plan only */}
          {!hasImages && hasFloorPlans && (
            <div className="rounded-lg border p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1 mb-3">
                <Layers className="h-3.5 w-3.5" /> Floor Plan
              </p>
              <div className="flex justify-center bg-white p-4 rounded">
                <img src={listing.floorPlans[0].data} alt="Floor plan" className="max-h-[32rem] object-contain" />
              </div>
            </div>
          )}

          {/* No media */}
          {!hasImages && !hasFloorPlans && (
            <div className="flex items-center justify-center rounded-lg border bg-secondary/20 py-8">
              <div className="text-center">
                <ImageIcon className="mx-auto h-8 w-8 text-muted-foreground/30" />
                <p className="mt-2 text-xs text-muted-foreground">No images available</p>
              </div>
            </div>
          )}

          {/* Generate mock up video: first property image blurred — squircle + fluid edge loader */}
          {hasImages && (
            <button
              type="button"
              onClick={() => navigate(`/location/${listing.rank}/3d`, { state: { listing } })}
              className="relative w-full overflow-hidden rounded-[1.25rem] transition-transform hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-white/50 focus:ring-offset-2 focus:ring-offset-transparent"
            >
              <img
                src={listing.images[0]?.data}
                alt="Render 3D mock up"
                className="w-full max-h-64 object-cover blur-md brightness-75"
              />
              <span className="absolute inset-0 flex items-center justify-center rounded-[1.25rem]">
                {/* Wrapper sized to the inner pill so the loader traces around it */}
                <span className="relative inline-flex items-center justify-center">
                  {/* Fluid loading worm tracing the inner pill edge */}
                  <svg
                    className="absolute inset-0 h-full w-full pointer-events-none rounded-[1rem]"
                    viewBox="0 0 100 40"
                    preserveAspectRatio="none"
                  >
                    <rect
                      x="1"
                      y="1"
                      width="98"
                      height="38"
                      rx="16"
                      ry="16"
                      fill="none"
                      stroke="rgba(255,255,255,0.95)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray="90 154"
                      className="animate-edge-loader"
                    />
                  </svg>
                  <span className="relative z-10 rounded-[1rem] bg-white/20 backdrop-blur-xl border border-white/20 px-8 py-4 text-base font-semibold text-foreground shadow-[0_8px_32px_rgba(0,0,0,0.08)]">
                    Render 3D Mock Up
                  </span>
                </span>
              </span>
            </button>
          )}

          {/* Cost breakdown line chart */}
          {guideNumeric != null && (
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-semibold flex items-center gap-1.5 mb-1">
                  <PoundSterling className="h-3.5 w-3.5 text-primary" />
                  Investment Breakdown
                </p>
                <p className="text-[10px] text-muted-foreground mb-3">
                  Estimated costs at a glance
                </p>
                {(() => {
                  const bid = guideNumeric;
                  const maxBid = suggestedBid ?? Math.round(bid * 1.15 / 500) * 500;
                  const renoEst = Math.round(bid * 0.15 / 1000) * 1000;
                  const minTotal = bid + renoEst;
                  const maxTotal = maxBid + renoEst;

                  const COLORS = ["#6366f1", "#8b5cf6", "#f59e0b", "#0d9488", "#22c55e"];

                  const chartData = [
                    { label: "Guide Price", value: bid },
                    { label: "Max Bid", value: maxBid },
                    { label: "Reno Estimate", value: renoEst },
                    { label: "Total (Low)", value: minTotal },
                    { label: "Total (High)", value: maxTotal },
                  ];

                  const formatK = (v: number) =>
                    v >= 1_000_000 ? `£${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `£${(v / 1000).toFixed(0)}k` : `£${v}`;

                  return (
                    <>
                      <div className="w-full" style={{ height: 220 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={chartData}
                            layout="vertical"
                            margin={{ top: 5, right: 45, bottom: 5, left: 5 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" opacity={0.15} horizontal={false} />
                            <XAxis
                              type="number"
                              tickFormatter={formatK}
                              tick={{ fontSize: 10, fill: "#71717a" }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              type="category"
                              dataKey="label"
                              tick={{ fontSize: 11, fill: "#71717a" }}
                              axisLine={false}
                              tickLine={false}
                              width={95}
                            />
                            <RechartsTooltip
                              formatter={(v: number) => [formatGBP(v), ""]}
                              contentStyle={{ fontSize: 12, borderRadius: 8 }}
                            />
                            <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}
                              label={{ position: "right", fontSize: 10, fill: "#52525b", formatter: (v: number) => formatK(v) }}
                            >
                              {chartData.map((_, i) => (
                                <Cell key={i} fill={COLORS[i]} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        Renovation estimate is ~15% of guide price. Totals = bid + renovation. Indicative only.
                      </p>
                    </>
                  );
                })()}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right column: actions + price breakdown stacking down */}
        <div className="w-full lg:w-[28rem] xl:w-[32rem] 2xl:w-[36rem] shrink-0 flex flex-col gap-3">
          {/* Favourite / View Listing bar — same width as the 3 boxes */}
          <div className="flex rounded-lg border overflow-hidden">
            <Button
              variant={faved ? "default" : "outline"}
              size="sm"
              className={cn(
                "flex-1 h-9 rounded-none gap-1.5 text-xs font-medium border-0 border-r border-border",
                faved && "bg-red-500 hover:bg-red-600 border-red-500"
              )}
              onClick={() => setFaved(toggleFavourite(listing))}
            >
              <Heart className={cn("h-3.5 w-3.5 shrink-0", faved && "fill-white")} />
              {faved ? "Favourited" : "Favourite"}
            </Button>
            {listing.url ? (
              <Button size="sm" variant="ghost" className="flex-1 h-9 rounded-none gap-1.5 text-xs font-medium" asChild>
                <a href={listing.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  View Listing
                </a>
              </Button>
            ) : (
              <div className="flex-1 h-9" />
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Card className="flex flex-col">
              <CardContent className="p-3 flex flex-col flex-1">
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Starting Bid Price
                </p>
                <p className="mt-1 text-lg font-bold font-sans">
                  {formatDisplayPrice(listing.price)}
                </p>
                {listing.plusFees && (
                  <p className="mt-0.5 text-[10px] text-muted-foreground">Plus fees</p>
                )}
              </CardContent>
            </Card>

            <Card className="flex flex-col">
              <CardContent className="p-3 flex flex-col flex-1">
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Suggested Bid Price
                </p>
                {suggestedBid != null ? (
                  <>
                    <p className="mt-1 text-lg font-bold font-sans">
                      {formatGBP(suggestedBid)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">Blended estimate · yield + area</p>
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-lg font-bold font-sans text-muted-foreground/40">
                      —
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {rentLoading ? "Loading…" : "Need rent data"}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>

            <Card className={cn("flex flex-col", ratingBg)}>
              <CardContent className="p-3 flex flex-col flex-1">
                <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  {rating.percentage !== null && rating.percentage >= 60 ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <XCircle className="h-3 w-3" />
                  )}
                  Approval Rate
                </p>
                {rating.percentage !== null ? (
                  <>
                    <p className={cn("mt-1 text-lg font-bold", ratingColor)}>
                      {rating.percentage}%
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {rating.ratio} within 500m
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {rating.error || "No data"}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <PlanningBreakdownChart postcode={listing.postcode} onDataLoaded={setPlanningData} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <TrendingUp className="h-3 w-3" />
                  Area Average Price
                </p>
                {pricesLoading ? (
                  <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                  </div>
                ) : areaPrices && areaPrices.count > 0 ? (
                  <>
                    <p className="mt-1 text-2xl font-bold">
                      {formatGBP(areaPrices.avgPrice!)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Based on {areaPrices.count.toLocaleString()} sales in {areaPrices.area} ({areaPrices.level})
                    </p>
                    {guideNumeric != null && areaPrices.avgPrice != null && areaPrices.avgPrice >= 1000 && (() => {
                      const pct = guideNumeric < areaPrices.avgPrice
                        ? ((areaPrices.avgPrice - guideNumeric) / areaPrices.avgPrice) * 100
                        : ((guideNumeric - areaPrices.avgPrice) / areaPrices.avgPrice) * 100;
                      if (pct > 90) return null;
                      const capped = Math.min(Math.round(pct), 999);
                      return (
                        <p className={cn(
                          "text-[11px] font-medium mt-0.5",
                          guideNumeric < areaPrices.avgPrice ? "text-green-600" : "text-amber-600"
                        )}>
                          {guideNumeric < areaPrices.avgPrice
                            ? `${capped}% below area average`
                            : `${capped}% above area average`}
                        </p>
                      );
                    })()}
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">No area data</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <Home className="h-3 w-3" />
                  Monthly Rent
                </p>
                {rentLoading ? (
                  <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                  </div>
                ) : rentStats && rentStats.mean ? (
                  <>
                    <p className="mt-1 text-2xl font-bold">
                      {formatGBP(rentStats.mean)}<span className="text-sm font-normal text-muted-foreground">/mo</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Area average in {rentStats.area}
                    </p>

                    {rentStats.byBedroom.length > 0 && (() => {
                      const bedOptions = rentStats.byBedroom.filter(
                        (b) =>
                          (b.median != null || b.mean != null) &&
                          !["Room", "Studio", "Four+ Bedrooms"].includes(b.type)
                      );
                      if (bedOptions.length === 0) return null;

                      const active = selectedBedType
                        ? bedOptions.find((b) => b.type === selectedBedType) ?? bedOptions[0]
                        : bedOptions[0];

                      const displayRent = active.median ?? active.mean!;

                      const shortLabel = (t: string) =>
                        t.replace("One Bedroom", "1 Bed")
                          .replace("Two Bedrooms", "2 Bed")
                          .replace("Three Bedrooms", "3 Bed");

                      return (
                        <div className="mt-3 pt-3 border-t">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mb-2">
                            Estimate by Bedrooms (area typical)
                          </p>
                          <div className="flex gap-1.5 mb-3">
                            {bedOptions.map((b) => {
                              const isActive = b.type === active.type;
                              return (
                                <button
                                  key={b.type}
                                  type="button"
                                  onClick={() => setSelectedBedType(b.type)}
                                  className={cn(
                                    "flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                                    isActive
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-muted hover:bg-muted/80 text-muted-foreground"
                                  )}
                                >
                                  {shortLabel(b.type)}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-baseline gap-2">
                            <p className="text-xl font-bold">
                              {formatGBP(displayRent)}
                              <span className="text-sm font-normal text-muted-foreground">/mo</span>
                            </p>
                          </div>
                          <div className="mt-1 text-[10px] text-muted-foreground">
                            {active.median != null && active.mean != null && (
                              <span>Typical range in {rentStats.area} for this size.</span>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <p className="mt-3 text-[10px] text-muted-foreground">
                      Source: ONS Private Rental Market Statistics
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {rentStats?.message || "No rent data for this area"}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

        </div>
      </div>

      <div className="flex justify-center mt-8 mb-4">
        <Button
          className="gap-2 px-8 py-5 text-base"
          onClick={() => generatePropertyPDF({ listing, areaPrices, rentStats, planningData })}
        >
          <FileDown className="h-5 w-5" />
          Finish & Save as PDF
        </Button>
      </div>
    </main>
  );
}
