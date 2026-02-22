const API_BASE = "/api";

export interface PlanningRating {
  percentage: number | null;
  ratio: string | null;
  accepted: number;
  total: number;
  error: string | null;
}

export interface ListingImage {
  filename: string;
  data: string;
}

export interface SearchListing {
  rank: number;
  address: string | null;
  postcode: string | null;
  price: string | null;
  plusFees: boolean;
  url: string | null;
  planningRating: PlanningRating;
  images: ListingImage[];
  floorPlans: ListingImage[];
  imageCount: number;
}

export interface SearchResponse {
  count: number;
  totalFound: number;
  listings: SearchListing[];
  message?: string;
  error?: string;
}

export interface SearchParams {
  location: string;
  minPrice?: number;
  maxPrice?: number;
}

export async function searchProperties(params: SearchParams): Promise<SearchResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    const res = await fetch(`${API_BASE}/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: params.location,
        minPrice: params.minPrice ?? null,
        maxPrice: params.maxPrice ?? null,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      let body: { error?: string } = {};
      try {
        body = JSON.parse(text);
      } catch {
        // non-JSON response (e.g. HTML error page)
      }
      const serverMessage = body?.error || (text && text.length < 200 ? text : null);
      const message = serverMessage
        ? serverMessage
        : res.status === 502 || res.status === 503
          ? "Backend not responding. Is the Flask server running on port 5001?"
          : `Search failed (${res.status})`;
      throw new Error(message);
    }

    return res.json();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Search timed out. The backend may still be processing — try again.");
    }
    if (err instanceof TypeError && (err.message === "Failed to fetch" || err.message === "Load failed")) {
      throw new Error("Cannot reach backend. Is the Flask server running on port 5001?");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export interface Top3Listing {
  address: string | null;
  postcode: string | null;
  price: string | null;
  plus_fees: boolean;
  url: string | null;
  rating_percentage: number | null;
  rating_ratio: string | null;
  rating_error: string | null;
  no_of_images: number;
  inferred_floor_plan: string | null;
  images: ListingImage[];
  floor_plans: ListingImage[];
}

export interface Top3Response {
  count: number;
  listings: Top3Listing[];
  message?: string;
  error?: string;
}

export async function fetchTop3(): Promise<Top3Response> {
  const res = await fetch(`${API_BASE}/top3`);
  if (!res.ok) {
    return { count: 0, listings: [], error: `Failed to load (${res.status})` };
  }
  return res.json();
}

export interface AreaPriceTypeBreakdown {
  type: string;
  code: string;
  count: number;
  avgPrice: number;
  medianPrice: number;
  minPrice: number;
  maxPrice: number;
}

export interface AreaPricesResponse {
  count: number;
  area: string;
  level: string;
  avgPrice?: number;
  medianPrice?: number;
  minPrice?: number;
  maxPrice?: number;
  byType?: AreaPriceTypeBreakdown[];
  message?: string;
}

export async function fetchAreaPrices(postcode: string): Promise<AreaPricesResponse> {
  const res = await fetch(`${API_BASE}/area-prices?postcode=${encodeURIComponent(postcode)}`);
  if (!res.ok) {
    return { count: 0, area: postcode, level: "none", message: `Failed (${res.status})` };
  }
  return res.json();
}

export interface PlanningCategory {
  name: string;
  total: number;
  approved: number;
  notApproved: number;
  unknown: number;
  approvalRate: number;
}

export interface PlanningBreakdownResponse {
  postcode: string;
  totalApplications: number;
  totalApproved: number;
  overallApprovalRate: number;
  categories: PlanningCategory[];
  message?: string;
  error?: string;
}

export async function fetchPlanningBreakdown(postcode: string): Promise<PlanningBreakdownResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    const res = await fetch(`${API_BASE}/planning-breakdown`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postcode }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.error || `Planning breakdown failed (${res.status})`);
    }

    return res.json();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Planning breakdown timed out — try again.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export interface WallLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** 0 = ground floor, 1 = first floor */
  floor?: number;
}

export interface RoomLabel {
  label: string;
  cx: number;
  cy: number;
  /** 0 = ground floor, 1 = first floor */
  floor?: number;
}

export interface AnalyzeFloorplanResponse {
  walls: WallLine[];
  labels: RoomLabel[];
  totalWidth: number;
  totalHeight: number;
  error?: string;
}

export async function analyzeFloorplan(image: string): Promise<AnalyzeFloorplanResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    const res = await fetch(`${API_BASE}/analyze-floorplan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.error || `Floor plan analysis failed (${res.status})`);
    }

    return res.json();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Floor plan analysis timed out — try again.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export interface SuggestRoomsRequest {
  image: string;
  extraBedrooms: number;
  extraBaths: number;
  existingWalls: WallLine[];
  existingLabels: RoomLabel[];
  totalWidth: number;
  totalHeight: number;
}

export interface SuggestRoomsResponse {
  walls: WallLine[];
  labels: RoomLabel[];
  totalWidth: number;
  totalHeight: number;
  maxBedrooms?: number;
  maxBaths?: number;
  feasible?: boolean;
  message?: string;
  error?: string;
}

export async function suggestRooms(params: SuggestRoomsRequest): Promise<SuggestRoomsResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    const res = await fetch(`${API_BASE}/suggest-rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.error || `Room suggestion failed (${res.status})`);
    }

    return res.json();
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Room suggestion timed out — try again.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export interface RentBedroomBreakdown {
  type: string;
  count: number | null;
  mean: number | null;
  lowerQuartile: number | null;
  median: number | null;
  upperQuartile: number | null;
}

export interface RentStatsResponse {
  area: string;
  region?: string;
  mean?: number | null;
  median?: number | null;
  lowerQuartile?: number | null;
  upperQuartile?: number | null;
  count?: number | null;
  byBedroom: RentBedroomBreakdown[];
  message?: string;
}

export async function fetchRentStats(postcode: string): Promise<RentStatsResponse> {
  const res = await fetch(`${API_BASE}/rent-stats?postcode=${encodeURIComponent(postcode)}`);
  if (!res.ok) {
    return { area: postcode, byBedroom: [], message: `Failed (${res.status})` };
  }
  return res.json();
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}
