export type PropertyType = "house" | "flat" | "bungalow" | "commercial";
export type RenovationLevel = "light" | "medium" | "full" | "conversion";
export type TargetMetric = "yield" | "roi" | "cashflow";
export type FinancingMode = "cash" | "mortgage";

export interface PropertyInput {
  address: string;
  postcode: string;
  listingUrl?: string;
  guidePrice: number;
  propertyType: PropertyType;
  bedrooms: number;
  bathrooms: number;
  floorArea?: number; // m²
  images: string[]; // base64 data URLs
  floorPlan?: string; // base64 data URL
}

export interface MortgageInputs {
  ltv: number; // percentage e.g. 75
  rate: number; // annual % e.g. 5.5
  term: number; // years e.g. 25
}

export interface Assumptions {
  targetMetric: TargetMetric;
  targetValue: number; // e.g. 8 for 8% yield
  financing: FinancingMode;
  mortgage?: MortgageInputs;
  stampDuty: number;
  auctionFees: number;
  legalFees: number;
  renovationLevel: RenovationLevel;
  timelineMonths: number;
  occupancyPercent: number; // e.g. 92
  voidWeeks: number;
  operatingCostPercent: number; // e.g. 15
  contingencyPercent: number; // e.g. 10
}

export interface Scenario {
  id: string;
  name: string;
  description: string;
  unitsCount: number;
  layoutNotes: string;
  worksSummary: string;
  renovationCostLow: number;
  renovationCostHigh: number;
  timelineMonths: number;
  likelihoodScore: number; // 0–100
  likelihoodReasons: string[];
  enabled: boolean;
}

export interface ScenarioResult {
  scenarioId: string;
  grossAnnualRent: number;
  grossAnnualRentHigh: number;
  occupancyAdjustedRent: number;
  operatingCosts: number;
  noi: number;
  totalProjectCost: number;
  yieldPercent: number;
  roiPercent: number;
  monthlyCashflow: number;
  maxBid: number;
  maxBidLow: number; // sensitivity
  maxBidHigh: number; // sensitivity
  compositeScore: number;
}

export interface Analysis {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  property: PropertyInput;
  assumptions: Assumptions;
  scenarios: Scenario[];
  results: ScenarioResult[];
  currentStep: number; // 0-4 for steps A-E
  selectedScenarioId?: string;
}

// Mock API types
export interface CompData {
  address: string;
  price: number;
  date: string;
  bedrooms: number;
  propertyType: string;
  distance: string;
}

export interface RentData {
  propertyType: string;
  bedrooms: number;
  monthlyRentLow: number;
  monthlyRentMid: number;
  monthlyRentHigh: number;
  area: string;
}

export interface ApprovalData {
  type: string;
  description: string;
  outcome: "approved" | "refused";
  date: string;
  area: string;
  reference: string;
}
