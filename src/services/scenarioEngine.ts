import type { PropertyInput, Assumptions, Scenario, RentData, ApprovalData } from "@/types/analysis";
import { fetchRentEstimates, fetchApprovals } from "@/services/mockData";

/**
 * Generate 2–5 renovation/conversion scenarios based on property attributes,
 * local rent data, and council approval patterns.
 */
export async function generateScenarios(
  property: PropertyInput,
  assumptions: Assumptions
): Promise<Scenario[]> {
  const [rents, approvals] = await Promise.all([
    fetchRentEstimates(property.postcode, property.propertyType),
    fetchApprovals(property.postcode),
  ]);

  const scenarios: Scenario[] = [];
  const area = property.floorArea ?? estimateFloorArea(property.bedrooms, property.propertyType);

  // ── Scenario 1: Single let refurb (always generated) ─────────
  scenarios.push(buildSingleLet(property, assumptions, rents, approvals, area));

  // ── Scenario 2: HMO (if ≥3 beds or area ≥ 80m²) ─────────────
  if (property.bedrooms >= 3 || area >= 80) {
    scenarios.push(buildHMO(property, assumptions, rents, approvals, area));
  }

  // ── Scenario 3: 2-flat conversion (if area ≥ 70m²) ──────────
  if (area >= 70) {
    scenarios.push(build2Flat(property, assumptions, rents, approvals, area));
  }

  // ── Scenario 4: 3-flat conversion (if area ≥ 100m²) ─────────
  if (area >= 100) {
    scenarios.push(build3Flat(property, assumptions, rents, approvals, area));
  }

  // ── Scenario 5: Loft + extension upsized let (if house) ─────
  if (property.propertyType === "house" && property.bedrooms <= 3) {
    scenarios.push(buildLoftExtension(property, assumptions, rents, approvals, area));
  }

  return scenarios.slice(0, 5);
}

// ── Helpers ──────────────────────────────────────────────────────

function estimateFloorArea(beds: number, type: string): number {
  const base: Record<string, number> = { house: 65, flat: 45, bungalow: 60, commercial: 80 };
  return (base[type] ?? 65) + beds * 12;
}

function renoCostPerM2(level: string): [number, number] {
  switch (level) {
    case "light": return [350, 550];
    case "medium": return [600, 900];
    case "full": return [950, 1400];
    case "conversion": return [1200, 1800];
    default: return [600, 900];
  }
}

function approvalRate(approvals: ApprovalData[], type: string): number {
  const relevant = approvals.filter((a) => a.type.toLowerCase().includes(type.toLowerCase()));
  if (relevant.length === 0) return 50;
  const approved = relevant.filter((a) => a.outcome === "approved").length;
  return Math.round((approved / relevant.length) * 100);
}

function rentForBeds(rents: RentData[], beds: number, type = "House"): { low: number; mid: number; high: number } {
  const match = rents.find((r) => r.bedrooms === beds && r.propertyType.toLowerCase() === type.toLowerCase());
  if (match) return { low: match.monthlyRentLow, mid: match.monthlyRentMid, high: match.monthlyRentHigh };
  const fallback = rents.find((r) => r.bedrooms === beds);
  if (fallback) return { low: fallback.monthlyRentLow, mid: fallback.monthlyRentMid, high: fallback.monthlyRentHigh };
  return { low: 700, mid: 850, high: 1000 };
}

// ── Scenario builders ───────────────────────────────────────────

function buildSingleLet(p: PropertyInput, a: Assumptions, rents: RentData[], approvals: ApprovalData[], area: number): Scenario {
  const [lo, hi] = renoCostPerM2(a.renovationLevel);
  return {
    id: crypto.randomUUID(),
    name: "Single Let Refurb",
    description: `Full refurbishment as a ${p.bedrooms}-bed single let`,
    unitsCount: 1,
    layoutNotes: "Retain existing layout, modernise throughout",
    worksSummary: "New kitchen, bathroom, rewire, replaster, decoration",
    renovationCostLow: Math.round(area * lo * 0.7),
    renovationCostHigh: Math.round(area * hi * 0.7),
    timelineMonths: Math.max(2, a.timelineMonths - 2),
    likelihoodScore: 95,
    likelihoodReasons: ["No planning required", "Standard refurbishment scope", "High rental demand for family homes"],
    enabled: true,
  };
}

function buildHMO(p: PropertyInput, a: Assumptions, rents: RentData[], approvals: ApprovalData[], area: number): Scenario {
  const rate = approvalRate(approvals, "HMO");
  const rooms = Math.min(Math.floor(area / 15), p.bedrooms + 2);
  return {
    id: crypto.randomUUID(),
    name: `${rooms}-Room HMO`,
    description: `Convert to ${rooms}-room House in Multiple Occupation`,
    unitsCount: rooms,
    layoutNotes: `${rooms} lettable rooms with shared kitchen & bathrooms`,
    worksSummary: "Fire doors, en-suites where possible, shared kitchen upgrade, licensing compliance",
    renovationCostLow: Math.round(area * 800),
    renovationCostHigh: Math.round(area * 1200),
    timelineMonths: a.timelineMonths,
    likelihoodScore: Math.min(90, rate + 10),
    likelihoodReasons: [
      `${rate}% HMO-related approvals in area`,
      rooms <= 6 ? "Below mandatory HMO threshold (6+)" : "Mandatory HMO licence required",
      "Strong demand for room lets in urban areas",
    ],
    enabled: true,
  };
}

function build2Flat(p: PropertyInput, a: Assumptions, rents: RentData[], approvals: ApprovalData[], area: number): Scenario {
  const rate = approvalRate(approvals, "Flat");
  return {
    id: crypto.randomUUID(),
    name: "2-Flat Conversion",
    description: "Convert into 2 self-contained flats (1×2-bed, 1×1-bed)",
    unitsCount: 2,
    layoutNotes: "Ground floor 2-bed flat, first floor 1-bed flat",
    worksSummary: "Structural alterations, 2 kitchens, 2 bathrooms, fire separation, separate meters",
    renovationCostLow: Math.round(area * 1000),
    renovationCostHigh: Math.round(area * 1500),
    timelineMonths: a.timelineMonths + 2,
    likelihoodScore: Math.min(85, rate + 5),
    likelihoodReasons: [
      `${rate}% flat conversion approvals in area`,
      area >= 80 ? "Adequate floor area for 2 units" : "Floor area tight — may need extension",
      "Planning permission typically required",
    ],
    enabled: true,
  };
}

function build3Flat(p: PropertyInput, a: Assumptions, rents: RentData[], approvals: ApprovalData[], area: number): Scenario {
  const rate = approvalRate(approvals, "Flat");
  return {
    id: crypto.randomUUID(),
    name: "3-Flat Conversion",
    description: "Convert into 3 self-contained studio/1-bed flats",
    unitsCount: 3,
    layoutNotes: "Ground floor 1-bed, first floor studio, loft 1-bed",
    worksSummary: "Major structural work, loft conversion, 3 kitchens/bathrooms, fire safety",
    renovationCostLow: Math.round(area * 1300),
    renovationCostHigh: Math.round(area * 1900),
    timelineMonths: a.timelineMonths + 5,
    likelihoodScore: Math.max(20, rate - 15),
    likelihoodReasons: [
      `${rate}% flat conversion approvals (3-unit typically harder)`,
      area >= 120 ? "Good floor area for 3 units" : "Floor area borderline for 3 units",
      "Loft conversion adds complexity & cost",
    ],
    enabled: true,
  };
}

function buildLoftExtension(p: PropertyInput, a: Assumptions, rents: RentData[], approvals: ApprovalData[], area: number): Scenario {
  const rate = approvalRate(approvals, "Loft");
  const newBeds = p.bedrooms + 1;
  return {
    id: crypto.randomUUID(),
    name: `Extend to ${newBeds}-Bed`,
    description: `Loft conversion + rear extension to create a ${newBeds}-bed home`,
    unitsCount: 1,
    layoutNotes: `Add bedroom & en-suite in loft, extend kitchen/diner at rear`,
    worksSummary: "Rear dormer loft, single-storey rear extension, kitchen refit",
    renovationCostLow: Math.round(area * 700 + 25000),
    renovationCostHigh: Math.round(area * 1100 + 35000),
    timelineMonths: a.timelineMonths + 1,
    likelihoodScore: Math.min(92, rate + 15),
    likelihoodReasons: [
      `${rate}% loft/extension approvals locally`,
      "Often Permitted Development (no planning needed)",
      "Adds significant value and rent potential",
    ],
    enabled: true,
  };
}
