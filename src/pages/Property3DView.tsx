import { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronDown, Home, Loader2, Minus, Plus, TrendingUp, AlertTriangle, X, Pencil, CornerDownRight, Check, Undo2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn, formatDisplayPrice } from "@/lib/utils";
import {
  fetchAreaPrices,
  fetchRentStats,
  analyzeFloorplan,
  suggestRooms,
  type AreaPricesResponse,
  type RentStatsResponse,
  type WallLine,
  type RoomLabel,
  type SearchListing,
} from "@/services/api";
import FloorPlan3D from "@/components/floor-plan-3d";
import type { PlacementMode } from "@/components/floor-plan-3d";

function formatGBP(n: number): string {
  return "£" + n.toLocaleString("en-GB");
}

export default function Property3DView() {
  const location = useLocation();
  const navigate = useNavigate();
  const listing = location.state?.listing as SearchListing | undefined;

  const [areaPrices, setAreaPrices] = useState<AreaPricesResponse | null>(null);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [rentStats, setRentStats] = useState<RentStatsResponse | null>(null);
  const [rentLoading, setRentLoading] = useState(false);
  const [rentExpanded, setRentExpanded] = useState(false);
  const [extraBedrooms, setExtraBedrooms] = useState(0);
  const [extraBaths, setExtraBaths] = useState(0);
  const [renderLoading, setRenderLoading] = useState(false);

  const [walls, setWalls] = useState<WallLine[] | null>(null);
  const [labels, setLabels] = useState<RoomLabel[] | null>(null);
  const [baseWalls, setBaseWalls] = useState<WallLine[] | null>(null);
  const [baseLabels, setBaseLabels] = useState<RoomLabel[] | null>(null);
  const [totalWidth, setTotalWidth] = useState(0);
  const [totalHeight, setTotalHeight] = useState(0);
  const [analysing, setAnalysing] = useState(false);
  const [suggestingRooms, setSuggestingRooms] = useState(false);
  const [maxBedrooms, setMaxBedrooms] = useState<number | null>(null);
  const [maxBaths, setMaxBaths] = useState<number | null>(null);
  const [feasibilityMsg, setFeasibilityMsg] = useState<string | null>(null);

  const [placementMode, setPlacementMode] = useState<PlacementMode | null>(null);
  const [pendingWalls, setPendingWalls] = useState<WallLine[]>([]);
  const [newRoomLabel, setNewRoomLabel] = useState("");
  const [manualHistory, setManualHistory] = useState<{ wallCount: number; addedLabel: boolean }[]>([]);

  const floorPlanUrl = listing?.floorPlans?.[0]?.data;

  const runAnalysis = useCallback(async (): Promise<{ walls: WallLine[]; labels: RoomLabel[] } | null> => {
    if (!floorPlanUrl) return null;
    setAnalysing(true);
    try {
      const result = await analyzeFloorplan(floorPlanUrl);
      setWalls(result.walls);
      setLabels(result.labels);
      setBaseWalls(result.walls);
      setBaseLabels(result.labels);
      setTotalWidth(result.totalWidth);
      setTotalHeight(result.totalHeight);
      return { walls: result.walls, labels: result.labels };
    } catch (err) {
      console.error("Floor plan analysis failed:", err);
      setWalls(null);
      setLabels(null);
      setBaseWalls(null);
      setBaseLabels(null);
      return null;
    } finally {
      setAnalysing(false);
    }
  }, [floorPlanUrl]);

  useEffect(() => {
    runAnalysis();
  }, [runAnalysis]);

  const requestAiRooms = useCallback(async (overrideData?: { walls: WallLine[]; labels: RoomLabel[] } | null) => {
    const currentWalls = overrideData?.walls ?? baseWalls;
    const currentLabels = overrideData?.labels ?? baseLabels;
    if (!floorPlanUrl || !currentWalls || currentWalls.length === 0) return;
    if (extraBedrooms === 0 && extraBaths === 0) {
      setWalls(currentWalls);
      setLabels(currentLabels);
      return;
    }
    setSuggestingRooms(true);
    try {
      const result = await suggestRooms({
        image: floorPlanUrl,
        extraBedrooms,
        extraBaths,
        existingWalls: currentWalls,
        existingLabels: currentLabels || [],
        totalWidth,
        totalHeight,
      });

      if (result.maxBedrooms != null) setMaxBedrooms(result.maxBedrooms);
      if (result.maxBaths != null) setMaxBaths(result.maxBaths);

      if (result.feasible === false) {
        setFeasibilityMsg(
          result.message || "Not enough space to add the requested rooms while meeting UK minimum size requirements (bedrooms ≥ 6.5 m², bathrooms ≥ 4.5 m²).",
        );
        setWalls(currentWalls);
        setLabels(currentLabels);
        return;
      }

      setWalls(result.walls);
      setLabels(result.labels);
      if (result.totalWidth) setTotalWidth(result.totalWidth);
      if (result.totalHeight) setTotalHeight(result.totalHeight);
    } catch (err) {
      console.error("AI room suggestion failed:", err);
      setWalls(currentWalls);
      setLabels(currentLabels);
    } finally {
      setSuggestingRooms(false);
    }
  }, [floorPlanUrl, baseWalls, baseLabels, extraBedrooms, extraBaths, totalWidth, totalHeight]);

  const handleWallsPlaced = useCallback((placed: WallLine[]) => {
    setPendingWalls(placed);
  }, []);

  const confirmPlacement = useCallback(() => {
    if (pendingWalls.length === 0) return;

    const updatedWalls = [...(walls || []), ...pendingWalls];
    setWalls(updatedWalls);

    if (newRoomLabel.trim()) {
      const allX = pendingWalls.flatMap((w) => [w.x1, w.x2]);
      const allY = pendingWalls.flatMap((w) => [w.y1, w.y2]);
      const minX = Math.min(...allX);
      const maxX = Math.max(...allX);
      const minY = Math.min(...allY);
      const maxY = Math.max(...allY);
      let cx = (minX + maxX) / 2;
      let cy = (minY + maxY) / 2;

      if (pendingWalls.length === 1) {
        const w = pendingWalls[0];
        const isH = Math.abs(w.y2 - w.y1) < Math.abs(w.x2 - w.x1);
        if (isH) cy += 0.5;
        else cx += 0.5;
      }

      const fl = pendingWalls[0]?.floor ?? 0;
      setLabels([...(labels || []), { label: newRoomLabel.trim(), cx, cy, floor: fl }]);
    }

    setPendingWalls([]);
    setNewRoomLabel("");
    setPlacementMode(null);
  }, [pendingWalls, walls, labels, newRoomLabel]);

  const cancelPlacement = useCallback(() => {
    setPendingWalls([]);
    setNewRoomLabel("");
    setPlacementMode(null);
  }, []);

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
          <p className="mt-4 text-lg font-medium">No listing data available</p>
          <Button variant="outline" className="mt-6 gap-2" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        </div>
      </main>
    );
  }

  const guideNumeric = listing.price
    ? parseInt(listing.price.replace(/[^0-9]/g, ""), 10) || null
    : null;

  return (
    <main className="px-4 pb-12 sm:px-6 lg:px-8">
      <div className="py-4">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-muted-foreground hover:text-foreground"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
        <div className="flex-1 min-w-0">
          <FloorPlan3D
            floorPlanUrl={floorPlanUrl}
            walls={walls}
            labels={labels}
            analysing={analysing || suggestingRooms}
            placementMode={placementMode}
            pendingWalls={pendingWalls}
            onWallsPlaced={handleWallsPlaced}
          />
        </div>

        <div className="w-full lg:w-80 xl:w-96 shrink-0 flex flex-col gap-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                AI Generated
              </p>
              <div className="mt-3 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-medium">Extra bedrooms</span>
                  <div className="flex items-center gap-1 rounded-md border bg-muted/30 p-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() => setExtraBedrooms((n) => Math.max(0, n - 1))}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="min-w-[2rem] text-center text-sm font-semibold tabular-nums">
                      {extraBedrooms}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      disabled={maxBedrooms !== null && extraBedrooms >= maxBedrooms}
                      onClick={() => {
                        if (maxBedrooms !== null && extraBedrooms >= maxBedrooms) {
                          setFeasibilityMsg(
                            `Cannot add more than ${maxBedrooms} extra bedroom${maxBedrooms !== 1 ? "s" : ""} — each bedroom requires at least 6.5 m² and the floor plan doesn't have enough space.`,
                          );
                          return;
                        }
                        setExtraBedrooms((n) => n + 1);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-medium">Extra baths</span>
                  <div className="flex items-center gap-1 rounded-md border bg-muted/30 p-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() => setExtraBaths((n) => Math.max(0, n - 1))}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="min-w-[2rem] text-center text-sm font-semibold tabular-nums">
                      {extraBaths}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      disabled={maxBaths !== null && extraBaths >= maxBaths}
                      onClick={() => {
                        if (maxBaths !== null && extraBaths >= maxBaths) {
                          setFeasibilityMsg(
                            `Cannot add more than ${maxBaths} extra bathroom${maxBaths !== 1 ? "s" : ""} — each bathroom requires at least 3.5 m² and the floor plan doesn't have enough space.`,
                          );
                          return;
                        }
                        setExtraBaths((n) => n + 1);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
              <Button
                className="w-full mt-4 gap-2"
                disabled={renderLoading || analysing || suggestingRooms}
                onClick={async () => {
                  setRenderLoading(true);
                  try {
                    let data = baseWalls ? { walls: baseWalls, labels: baseLabels || [] } : null;
                    if (!data) {
                      data = await runAnalysis();
                    }
                    await requestAiRooms(data);
                  } finally {
                    setRenderLoading(false);
                  }
                }}
              >
                {(renderLoading || analysing || suggestingRooms) && <Loader2 className="h-4 w-4 animate-spin" />}
                Render
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Manual Partition
              </p>
              {!placementMode ? (
                <div className="mt-3 space-y-2">
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 gap-1.5"
                      disabled={!walls || walls.length === 0 || analysing || suggestingRooms}
                      onClick={() => setPlacementMode("wall")}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Add Wall
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 gap-1.5"
                      disabled={!walls || walls.length === 0 || analysing || suggestingRooms}
                      onClick={() => setPlacementMode("l-corner")}
                    >
                      <CornerDownRight className="h-3.5 w-3.5" />
                      L-Corner
                    </Button>
                  </div>
                  {manualHistory.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full gap-1.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={removeLastPlacement}
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Remove Last
                    </Button>
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-xs text-muted-foreground">
                    {placementMode === "wall"
                      ? "Click two points on the floor to place a partition wall."
                      : "Click the corner point, then two arm endpoints to create an L-shaped partition."}
                  </p>
                  {pendingWalls.length > 0 && (
                    <>
                      <div>
                        <label className="text-xs font-medium" htmlFor="room-name">
                          Room name
                        </label>
                        <Input
                          id="room-name"
                          value={newRoomLabel}
                          onChange={(e) => setNewRoomLabel(e.target.value)}
                          placeholder="e.g. Bedroom 3"
                          className="mt-1"
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" className="flex-1 gap-1.5" onClick={confirmPlacement}>
                          <Check className="h-3.5 w-3.5" />
                          Confirm
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1" onClick={cancelPlacement}>
                          Cancel
                        </Button>
                      </div>
                    </>
                  )}
                  {pendingWalls.length === 0 && (
                    <Button size="sm" variant="outline" className="w-full" onClick={cancelPlacement}>
                      Cancel
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Starting bid price
              </p>
              <p className="mt-1 text-2xl font-bold font-sans">
                {formatDisplayPrice(listing.price)}
              </p>
              {listing.plusFees && (
                <p className="mt-0.5 text-[10px] text-muted-foreground">Plus fees</p>
              )}
            </CardContent>
          </Card>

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
                  <p className="text-[10px] text-muted-foreground">
                    Based on {areaPrices.count.toLocaleString()} sales in {areaPrices.area} ({areaPrices.level})
                  </p>
                  {guideNumeric != null && areaPrices.avgPrice != null && areaPrices.avgPrice >= 1000 && (() => {
                    const pct = guideNumeric < areaPrices.avgPrice
                      ? ((areaPrices.avgPrice - guideNumeric) / areaPrices.avgPrice) * 100
                      : ((guideNumeric - areaPrices.avgPrice) / areaPrices.avgPrice) * 100;
                    if (pct > 90) return null;
                    const capped = Math.min(Math.round(pct), 999);
                    return (
                      <p
                        className={cn(
                          "text-[10px] font-medium mt-0.5",
                          guideNumeric < areaPrices.avgPrice ? "text-green-600" : "text-amber-600"
                        )}
                      >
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
                Average Monthly Rent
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
                  <p className="text-[10px] text-muted-foreground">
                    Median {formatGBP(rentStats.median!)} in {rentStats.area}
                    {rentStats.region ? ` · ${rentStats.region}` : ""}
                  </p>
                  {rentStats.byBedroom.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setRentExpanded(!rentExpanded)}
                        className="mt-2 flex w-full items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Breakdown by bedroom
                        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", rentExpanded && "rotate-180")} />
                      </button>
                      {rentExpanded && (
                        <div className="mt-2 space-y-2">
                          {rentStats.byBedroom.map((br) => (
                            <div key={br.type} className="flex items-center justify-between rounded-md border px-3 py-2">
                              <span className="text-xs font-medium">{br.type}</span>
                              <div className="text-right">
                                <span className="text-sm font-bold">{br.mean ? formatGBP(br.mean) : "–"}</span>
                                {br.median && (
                                  <span className="ml-2 text-[10px] text-muted-foreground">
                                    median {formatGBP(br.median)}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                  <p className="mt-2 text-[10px] text-muted-foreground">
                    Source: ONS Private Rental Market Statistics (Oct 2022 – Sep 2023)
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

      {feasibilityMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="relative mx-4 w-full max-w-lg rounded-2xl bg-white p-8 shadow-2xl">
            <button
              onClick={() => setFeasibilityMsg(null)}
              className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-col items-center text-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
                <AlertTriangle className="h-7 w-7 text-amber-600" />
              </div>

              <h3 className="text-xl font-semibold text-foreground">
                Space Limit Reached
              </h3>

              <p className="text-sm leading-relaxed text-muted-foreground max-w-sm">
                {feasibilityMsg}
              </p>

              <div className="mt-2 rounded-lg bg-muted/50 px-4 py-3 text-xs text-muted-foreground w-full">
                <p className="font-medium text-foreground mb-1">UK Minimum Standards</p>
                <div className="flex justify-center gap-6">
                  <span>Bedroom ≥ 6.5 m²</span>
                  <span>Bathroom ≥ 3.5 m²</span>
                </div>
              </div>

              <Button
                className="mt-2 w-full max-w-[200px]"
                onClick={() => setFeasibilityMsg(null)}
              >
                Got it
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
