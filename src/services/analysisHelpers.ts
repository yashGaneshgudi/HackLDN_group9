import type { Analysis, Assumptions, PropertyInput } from "@/types/analysis";

export function createBlankAnalysis(): Analysis {
  return {
    id: crypto.randomUUID(),
    name: "New Analysis",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    currentStep: 0,
    property: {
      address: "",
      postcode: "",
      listingUrl: "",
      guidePrice: 0,
      propertyType: "house",
      bedrooms: 3,
      bathrooms: 1,
      floorArea: undefined,
      images: [],
      floorPlan: undefined,
    },
    assumptions: {
      targetMetric: "yield",
      targetValue: 8,
      financing: "cash",
      mortgage: { ltv: 75, rate: 5.5, term: 25 },
      stampDuty: 0,
      auctionFees: 1500,
      legalFees: 2000,
      renovationLevel: "medium",
      timelineMonths: 4,
      occupancyPercent: 92,
      voidWeeks: 4,
      operatingCostPercent: 15,
      contingencyPercent: 10,
    },
    scenarios: [],
    results: [],
    selectedScenarioId: undefined,
  };
}

/** UK SDLT for additional properties (investor rates) */
export function calculateStampDuty(price: number): number {
  if (price <= 0) return 0;
  let tax = 0;
  const bands = [
    { threshold: 250000, rate: 0.03 },
    { threshold: 925000, rate: 0.08 },
    { threshold: 1500000, rate: 0.13 },
    { threshold: Infinity, rate: 0.15 },
  ];
  let prev = 0;
  for (const band of bands) {
    if (price <= prev) break;
    const taxable = Math.min(price, band.threshold) - prev;
    if (taxable > 0) tax += taxable * band.rate;
    prev = band.threshold;
  }
  return Math.round(tax);
}
