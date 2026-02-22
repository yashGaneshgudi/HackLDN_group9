import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Heart, MapPin, Trophy, ExternalLink, ChevronLeft, ChevronRight, Image as ImageIcon, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn, formatDisplayPrice } from "@/lib/utils";
import { getFavourites, removeFavourite, type FavouriteListing } from "@/services/favourites";

export default function SavedAnalyses() {
  const [favourites, setFavourites] = useState<FavouriteListing[]>(() => getFavourites());
  const navigate = useNavigate();

  const handleUnfavourite = (listing: FavouriteListing) => {
    removeFavourite(listing);
    setFavourites(getFavourites());
  };

  return (
    <main className="container max-w-5xl py-12">
      <div className="flex items-center justify-between gap-4 flex-wrap mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold flex items-center gap-2">
            <Heart className="h-6 w-6 text-red-500 fill-red-500" />
            Favourites
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {favourites.length === 0
              ? "No favourited properties yet."
              : `${favourites.length} favourited propert${favourites.length === 1 ? "y" : "ies"}`}
          </p>
        </div>
      </div>

      {favourites.length === 0 ? (
        <div className="mt-16 text-center text-muted-foreground">
          <Heart className="mx-auto mb-3 h-10 w-10 opacity-30" />
          <p>You haven't favourited any properties yet.</p>
          <p className="mt-1 text-xs">Click the heart icon on any property to save it here.</p>
          <Button className="mt-4" size="sm" onClick={() => navigate("/search")}>
            Search Properties
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {favourites.map((listing, i) => (
            <FavouriteCard
              key={`${listing.address}-${listing.postcode}-${i}`}
              listing={listing}
              onUnfavourite={() => handleUnfavourite(listing)}
            />
          ))}
        </div>
      )}

      <p className="mt-8 text-center text-[10px] text-muted-foreground">
        All favourites are stored locally in your browser and persist between sessions.
      </p>
    </main>
  );
}

function FavouriteCard({
  listing,
  onUnfavourite,
}: {
  listing: FavouriteListing;
  onUnfavourite: () => void;
}) {
  const navigate = useNavigate();
  const [imageIndex, setImageIndex] = useState(0);

  const hasImages = listing.images.length > 0;
  const rating = listing.planningRating;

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

  const prevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageIndex((i) => (i > 0 ? i - 1 : listing.images.length - 1));
  };
  const nextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImageIndex((i) => (i < listing.images.length - 1 ? i + 1 : 0));
  };

  const handleClick = () => {
    navigate(`/location/${listing.rank}`, { state: { listing } });
  };

  const favouritedDate = new Date(listing.favouritedAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <Card
      className="overflow-hidden transition-all cursor-pointer hover:shadow-lg hover:ring-2 hover:ring-primary/20"
      onClick={handleClick}
    >
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {listing.rank <= 3 && (
                <Badge variant={listing.rank === 1 ? "default" : listing.rank === 2 ? "secondary" : "outline"} className="shrink-0 gap-1">
                  {listing.rank === 1 && <Trophy className="h-3 w-3" />}
                  #{listing.rank}
                </Badge>
              )}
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
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Favourited {favouritedDate}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={(e) => {
                e.stopPropagation();
                onUnfavourite();
              }}
              title="Remove from favourites"
            >
              <Heart className="h-4 w-4 fill-red-500 text-red-500" />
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
                  {rating.ratio} approved within 500m
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {rating.error || "No data available"}
              </p>
            )}
          </div>
        </div>

        {hasImages && (
          <div className="relative overflow-hidden rounded-lg border bg-secondary/20">
            <img
              src={listing.images[imageIndex]?.data}
              alt={`Property image ${imageIndex + 1}`}
              className="mx-auto max-h-64 w-full object-contain"
            />
            {listing.images.length > 1 && (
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
                  {imageIndex + 1} / {listing.images.length}
                </div>
              </>
            )}
          </div>
        )}

        {hasImages && listing.images.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1" onClick={(e) => e.stopPropagation()}>
            {listing.images.slice(0, 8).map((img, i) => (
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
            {listing.images.length > 8 && (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded border text-xs text-muted-foreground">
                +{listing.images.length - 8}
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
