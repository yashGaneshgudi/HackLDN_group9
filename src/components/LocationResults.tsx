import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Trophy,
  MapPin,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Layers,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Heart,
} from "lucide-react";
import { cn, formatDisplayPrice } from "@/lib/utils";
import type { SearchResponse, SearchListing } from "@/services/api";
import { isFavourited, toggleFavourite } from "@/services/favourites";

interface Props {
  data: SearchResponse;
}

export default function LocationResults({ data }: Props) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold">
          Top {data.count} Locations
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Ranked by planning permission approval rate within 500m
          {data.totalFound > data.count && (
            <> &middot; {data.totalFound} total listings found</>
          )}
        </p>
      </div>

      {data.listings.map((listing) => (
        <ListingCard key={listing.rank} listing={listing} />
      ))}

      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5" />
        Planning data from Ibex API (500m radius). Images scraped from auctionhouse.co.uk.
      </div>
    </div>
  );
}

function ListingCard({ listing }: { listing: SearchListing }) {
  const navigate = useNavigate();
  const [faved, setFaved] = useState(() => isFavourited(listing));
  const rating = listing.planningRating;
  const hasImages = listing.images.length > 0;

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
      ? { label: "1st", variant: "default" as const, icon: Trophy }
      : listing.rank === 2
      ? { label: "2nd", variant: "secondary" as const, icon: null }
      : { label: "3rd", variant: "outline" as const, icon: null };

  const handleCardClick = () => {
    navigate(`/location/${listing.rank}`, { state: { listing } });
  };

  return (
    <Card
      className={cn(
        "overflow-hidden transition-all cursor-pointer hover:shadow-lg hover:ring-2 hover:ring-primary/20",
        listing.rank === 1 && "ring-2 ring-primary/30"
      )}
      onClick={handleCardClick}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={rankBadge.variant} className="shrink-0 gap-1">
                {rankBadge.icon && <Trophy className="h-3 w-3" />}
                #{listing.rank}
              </Badge>
              <CardTitle className="font-display text-lg leading-snug">
                {listing.address || "Unknown Address"}
              </CardTitle>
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
                setFaved(toggleFavourite(listing));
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
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Guide Price
            </p>
            <p className="mt-1 text-lg font-bold font-sans">
              {formatDisplayPrice(listing.price)}
            </p>
            {listing.plusFees && (
              <p className="mt-0.5 text-[10px] text-muted-foreground">Plus fees</p>
            )}
          </div>

          <div className={cn("rounded-lg p-3", ratingBg)}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
              {rating.percentage !== null && rating.percentage >= 60 ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <XCircle className="h-3 w-3" />
              )}
              Planning Approval Rate
            </p>
            {rating.percentage !== null ? (
              <>
                <p className={cn("mt-1 text-2xl font-bold", ratingColor)}>
                  {rating.percentage}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {rating.ratio} applications approved within 500m
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {rating.error || "No data available"}
              </p>
            )}
          </div>
        </div>

        {/* Preview image */}
        {hasImages && (
          <div className="overflow-hidden rounded-lg border bg-secondary/20">
            <img
              src={listing.images[0]?.data}
              alt="Property preview"
              className="mx-auto max-h-48 w-full object-contain"
            />
          </div>
        )}

        {!hasImages && (
          <div className="flex items-center justify-center rounded-lg border bg-secondary/20 py-6">
            <div className="text-center">
              <ImageIcon className="mx-auto h-6 w-6 text-muted-foreground/30" />
              <p className="mt-1.5 text-xs text-muted-foreground">
                No images available
              </p>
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
