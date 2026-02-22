import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  MapPin,
  PoundSterling,
  Search,
  CheckCircle2,
  XCircle,
  Trophy,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Home,
  BedDouble,
  Heart,
} from "lucide-react";
import { cn, formatDisplayPrice } from "@/lib/utils";
import { searchProperties, fetchTop3, type SearchResponse, type Top3Response, type SearchListing, type Top3Listing } from "@/services/api";
import LocationResults from "@/components/LocationResults";
import { toast } from "sonner";
import { isFavourited, toggleFavourite } from "@/services/favourites";

const PROPERTY_TYPES = [
  { id: "houses", label: "Houses" },
  { id: "flats", label: "Flats" },
  { id: "bungalows", label: "Bungalows" },
  { id: "land", label: "Land" },
  { id: "commercial", label: "Commercial" },
  { id: "other", label: "Other" },
] as const;

const BEDROOM_OPTIONS = [
  { value: "0", label: "No Min." },
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "5", label: "5+" },
] as const;

const MIN_PRICE_LIMIT = 0;
const MAX_PRICE_LIMIT = 1_000_000;
const PRICE_STEP = 5_000;

function formatPriceLabel(v: number): string {
  if (v >= 1_000_000) return `£${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `£${(v / 1_000).toFixed(0)}k`;
  return `£${v}`;
}

const PROGRESS_STEPS = [
  { label: "Searching auction listings...", duration: 4000 },
  { label: "Scraping property images & floor plans...", duration: 15000 },
  { label: "Ranking by approval rate...", duration: 23000 },
];

export default function LocationSearch() {
  const navigate = useNavigate();
  const [location, setLocation] = useState("");
  const [priceRange, setPriceRange] = useState<[number, number]>([MIN_PRICE_LIMIT, MAX_PRICE_LIMIT]);
  const [propertyType, setPropertyType] = useState("any");
  const [minBedrooms, setMinBedrooms] = useState("0");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [top3, setTop3] = useState<Top3Response | null>(null);
  const [progressStep, setProgressStep] = useState(0);
  const progressTimer = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    fetchTop3().then(setTop3).catch(() => {});
  }, []);

  useEffect(() => {
    if (loading) {
      setProgressStep(0);
      let step = 0;
      const advance = () => {
        step++;
        if (step < PROGRESS_STEPS.length) {
          setProgressStep(step);
        }
      };
      let elapsed = 0;
      progressTimer.current = setInterval(() => {
        elapsed += 1000;
        const threshold = PROGRESS_STEPS.slice(0, step + 1).reduce((a, s) => a + s.duration, 0);
        if (elapsed >= threshold && step < PROGRESS_STEPS.length - 1) {
          advance();
        }
      }, 1000);
    } else {
      if (progressTimer.current) clearInterval(progressTimer.current);
    }
    return () => {
      if (progressTimer.current) clearInterval(progressTimer.current);
    };
  }, [loading]);

  const canSearch = location.trim().length > 0 && !loading;

  const handleSearch = async () => {
    if (!canSearch) return;
    setLoading(true);
    setResults(null);

    try {
      const res = await searchProperties({
        location: location.trim(),
        minPrice: priceRange[0] > MIN_PRICE_LIMIT ? priceRange[0] : undefined,
        maxPrice: priceRange[1] < MAX_PRICE_LIMIT ? priceRange[1] : undefined,
      });
      setResults(res);
      if (res.count === 0) {
        toast.info("No listings found. Try a broader location or price range.");
      } else {
        toast.success(`Found ${res.count} top properties ranked by planning approval rate`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Search failed";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && canSearch) handleSearch();
  };

  return (
    <main className="container max-w-5xl pb-16">
      <div className="py-8 text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
          Find Top Auction <span className="text-gradient">Locations</span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground md:text-base">
          Enter a location and price range to discover the top 3 auction properties ranked
          by planning permission approval rates, with scraped images and floor plans.
        </p>
      </div>

      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display text-xl">
            <Search className="h-5 w-5 text-primary" />
            Search Properties
          </CardTitle>
          <CardDescription>
            Search by borough, town, region, or postcode district (e.g. Hackney, SW19, Manchester)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="location" className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              Location *
            </Label>
            <Input
              id="location"
              placeholder="e.g. London, Hackney, Manchester, SW19..."
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={100}
              disabled={loading}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Property Type */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Home className="h-3.5 w-3.5" />
                Property Type
              </Label>
              <Select value={propertyType} onValueChange={setPropertyType} disabled={loading}>
                <SelectTrigger className="bg-background/60 backdrop-blur-sm border-border/50">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any</SelectItem>
                  {PROPERTY_TYPES.map((pt) => (
                    <SelectItem key={pt.id} value={pt.id}>
                      {pt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Min Bedrooms */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <BedDouble className="h-3.5 w-3.5" />
                Min Bedrooms
              </Label>
              <Select value={minBedrooms} onValueChange={setMinBedrooms} disabled={loading}>
                <SelectTrigger className="bg-background/60 backdrop-blur-sm border-border/50">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BEDROOM_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Price Range Slider */}
          <div className="space-y-3">
            <Label className="flex items-center gap-1.5">
              <PoundSterling className="h-3.5 w-3.5" />
              Price Range
            </Label>
            <Slider
              min={MIN_PRICE_LIMIT}
              max={MAX_PRICE_LIMIT}
              step={PRICE_STEP}
              value={priceRange}
              onValueChange={(v) => setPriceRange(v as [number, number])}
              disabled={loading}
              className="py-2"
            />
            <div className="flex items-center justify-between text-sm">
              <span className="rounded-md border border-border/50 bg-background/60 backdrop-blur-sm px-3 py-1 font-medium">
                {formatPriceLabel(priceRange[0])}
              </span>
              <span className="text-xs text-muted-foreground">to</span>
              <span className="rounded-md border border-border/50 bg-background/60 backdrop-blur-sm px-3 py-1 font-medium">
                {priceRange[1] >= MAX_PRICE_LIMIT ? "£1M+" : formatPriceLabel(priceRange[1])}
              </span>
            </div>
          </div>

          <Button
            size="lg"
            className="w-full gap-2"
            disabled={!canSearch}
            onClick={handleSearch}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching & Analysing...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Search & Rank Locations
              </>
            )}
          </Button>

          {loading && (
            <div className="space-y-3 rounded-lg border bg-secondary/30 p-4">
              <p className="text-center text-sm font-medium">Analysing properties...</p>
              <div className="space-y-2">
                {PROGRESS_STEPS.map((step, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    {i < progressStep ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-600" />
                    ) : i === progressStep ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                    ) : (
                      <div className="h-3.5 w-3.5 shrink-0 rounded-full border" />
                    )}
                    <span className={i <= progressStep ? "text-foreground" : "text-muted-foreground"}>
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-center text-[10px] text-muted-foreground">
                This may take 30–60 seconds depending on the number of listings.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {results && results.count > 0 && (
        <div className="mt-8">
          <LocationResults data={results} />
        </div>
      )}

      {results && results.count === 0 && !loading && (
        <div className="mt-8 text-center">
          <Card className="mx-auto max-w-md">
            <CardContent className="py-8">
              <MapPin className="mx-auto h-10 w-10 text-muted-foreground/40" />
              <p className="mt-4 text-sm font-medium">No listings found</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {results.message || "Try a different location or wider price range."}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {!results && top3 && top3.count > 0 && (
        <div className="mt-8">
          <div className="text-center mb-6">
            <h2 className="font-display text-2xl font-bold">Last Saved Top {top3.count} Results</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ranked by planning permission approval rate within 500m
            </p>
          </div>
          <div className="space-y-6">
            {top3.listings.map((lst, i) => (
              <SavedListingCard key={i} listing={lst} rank={i + 1} />
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

function top3ToSearchListing(lst: Top3Listing, rank: number): SearchListing {
  return {
    rank,
    address: lst.address,
    postcode: lst.postcode,
    price: lst.price,
    plusFees: lst.plus_fees,
    url: lst.url,
    planningRating: {
      percentage: lst.rating_percentage,
      ratio: lst.rating_ratio,
      accepted: 0,
      total: 0,
      error: lst.rating_error,
    },
    images: lst.images ?? [],
    floorPlans: (lst.floor_plans ?? []).map((fp) => ({ filename: fp.filename, data: fp.data })),
    imageCount: lst.no_of_images,
  };
}

function SavedListingCard({ listing, rank }: { listing: Top3Listing; rank: number }) {
  const navigate = useNavigate();
  const [imageIndex, setImageIndex] = useState(0);
  const asSearch = top3ToSearchListing(listing, rank);
  const [faved, setFaved] = useState(() => isFavourited(asSearch));

  const images = listing.images ?? [];
  const hasImages = images.length > 0;

  const ratingColor =
    listing.rating_percentage === null
      ? "text-muted-foreground"
      : listing.rating_percentage >= 75
      ? "text-green-600"
      : listing.rating_percentage >= 50
      ? "text-amber-600"
      : "text-red-600";

  const ratingBg =
    listing.rating_percentage === null
      ? "bg-muted/30"
      : listing.rating_percentage >= 75
      ? "bg-green-50"
      : listing.rating_percentage >= 50
      ? "bg-amber-50"
      : "bg-red-50";

  const rankBadge =
    rank === 1
      ? { label: "1st", variant: "default" as const, icon: true }
      : rank === 2
      ? { label: "2nd", variant: "secondary" as const, icon: false }
      : { label: "3rd", variant: "outline" as const, icon: false };

  const prevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageIndex((i) => (i > 0 ? i - 1 : images.length - 1));
  };
  const nextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageIndex((i) => (i < images.length - 1 ? i + 1 : 0));
  };

  const handleClick = () => {
    navigate(`/location/${rank}`, { state: { listing: top3ToSearchListing(listing, rank) } });
  };

  return (
    <Card
      className={cn(
        "overflow-hidden transition-all cursor-pointer hover:shadow-lg hover:ring-2 hover:ring-primary/20",
        rank === 1 && "ring-2 ring-primary/30"
      )}
      onClick={handleClick}
    >
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={rankBadge.variant} className="shrink-0 gap-1">
                {rankBadge.icon && <Trophy className="h-3 w-3" />}
                #{rank}
              </Badge>
              <p className="font-display text-lg font-semibold leading-snug">
                {listing.address || "Unknown Address"}
              </p>
            </div>
            {listing.postcode && (
              <div className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" />
                {listing.postcode}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={(e) => {
                e.stopPropagation();
                setFaved(toggleFavourite(asSearch));
              }}
              title={faved ? "Remove from favourites" : "Add to favourites"}
            >
              <Heart className={cn("h-4 w-4", faved ? "fill-red-500 text-red-500" : "text-muted-foreground")} />
            </Button>
            {listing.url && (
              <Button
                variant="outline"
                size="sm"
                asChild
                onClick={(e) => e.stopPropagation()}
              >
                <a href={listing.url} target="_blank" rel="noopener noreferrer">
                  View Listing
                  <ExternalLink className="ml-1 h-3 w-3" />
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>

      <CardContent className="pt-0 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Guide Price
            </p>
            <p className="mt-1 text-lg font-bold font-sans">
              {formatDisplayPrice(listing.price)}
            </p>
            {listing.plus_fees && (
              <p className="mt-0.5 text-[10px] text-muted-foreground">Plus fees</p>
            )}
          </div>
          <div className={cn("rounded-lg p-3", ratingBg)}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
              {listing.rating_percentage !== null && listing.rating_percentage >= 60 ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <XCircle className="h-3 w-3" />
              )}
              Planning Approval Rate
            </p>
            {listing.rating_percentage !== null ? (
              <>
                <p className={cn("mt-1 text-2xl font-bold", ratingColor)}>
                  {listing.rating_percentage}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {listing.rating_ratio} approved within 500m
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {listing.rating_error || "No data available"}
              </p>
            )}
          </div>
        </div>

        {hasImages && (
          <div className="relative overflow-hidden rounded-lg border bg-secondary/20">
            <img
              src={images[imageIndex]?.data}
              alt={`Property image ${imageIndex + 1}`}
              className="mx-auto max-h-64 w-full object-contain"
            />
            {images.length > 1 && (
              <>
                <button
                  onClick={prevImage}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow-md backdrop-blur-sm hover:bg-background"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={nextImage}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/80 p-1.5 shadow-md backdrop-blur-sm hover:bg-background"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-background/80 px-2.5 py-1 text-[10px] font-medium backdrop-blur-sm">
                  {imageIndex + 1} / {images.length}
                </div>
              </>
            )}
          </div>
        )}

        {hasImages && images.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1" onClick={(e) => e.stopPropagation()}>
            {images.slice(0, 8).map((img, i) => (
              <button
                key={i}
                onClick={() => setImageIndex(i)}
                className={cn(
                  "h-14 w-14 shrink-0 overflow-hidden rounded border transition-all",
                  i === imageIndex
                    ? "ring-2 ring-primary border-primary"
                    : "hover:border-primary/40 opacity-70 hover:opacity-100"
                )}
              >
                <img src={img.data} alt={`Thumbnail ${i + 1}`} className="h-full w-full object-cover" />
              </button>
            ))}
            {images.length > 8 && (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded border text-xs text-muted-foreground">
                +{images.length - 8}
              </div>
            )}
          </div>
        )}

        {!hasImages && (
          <div className="flex items-center justify-center rounded-lg border bg-secondary/20 py-6">
            <div className="text-center">
              <ImageIcon className="mx-auto h-6 w-6 text-muted-foreground/30" />
              <p className="mt-1.5 text-xs text-muted-foreground">No images available</p>
            </div>
          </div>
        )}

        <p className="text-center text-xs font-medium text-primary">
          Click to view full details &rarr;
        </p>
      </CardContent>
    </Card>
  );
}
