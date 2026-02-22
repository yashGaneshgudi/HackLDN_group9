import type { CompData, RentData, ApprovalData } from "@/types/analysis";

// ── Comps API mock ──────────────────────────────────────────────
export async function fetchComps(postcode: string): Promise<CompData[]> {
  await delay(300);
  return [
    { address: "14 Grafton Road", price: 385000, date: "2025-09-12", bedrooms: 3, propertyType: "Terraced", distance: "0.1 mi" },
    { address: "27 Belmont Avenue", price: 410000, date: "2025-07-03", bedrooms: 3, propertyType: "Semi-detached", distance: "0.2 mi" },
    { address: "5 King Street", price: 320000, date: "2025-11-28", bedrooms: 2, propertyType: "Terraced", distance: "0.15 mi" },
    { address: "41 Park Lane", price: 475000, date: "2025-05-15", bedrooms: 4, propertyType: "Detached", distance: "0.3 mi" },
    { address: "Flat 2, 19 High Street", price: 215000, date: "2025-08-20", bedrooms: 2, propertyType: "Flat", distance: "0.1 mi" },
  ];
}

// ── Rent API mock ───────────────────────────────────────────────
export async function fetchRentEstimates(postcode: string, propertyType: string): Promise<RentData[]> {
  await delay(200);
  return [
    { propertyType: "House", bedrooms: 1, monthlyRentLow: 750, monthlyRentMid: 850, monthlyRentHigh: 950, area: postcode },
    { propertyType: "House", bedrooms: 2, monthlyRentLow: 950, monthlyRentMid: 1100, monthlyRentHigh: 1250, area: postcode },
    { propertyType: "House", bedrooms: 3, monthlyRentLow: 1200, monthlyRentMid: 1400, monthlyRentHigh: 1600, area: postcode },
    { propertyType: "Flat", bedrooms: 1, monthlyRentLow: 700, monthlyRentMid: 800, monthlyRentHigh: 950, area: postcode },
    { propertyType: "Flat", bedrooms: 2, monthlyRentLow: 900, monthlyRentMid: 1050, monthlyRentHigh: 1200, area: postcode },
  ];
}

// ── Council Approvals API mock ──────────────────────────────────
export async function fetchApprovals(postcode: string): Promise<ApprovalData[]> {
  await delay(250);
  return [
    { type: "HMO Conversion", description: "Change of use from C3 to C4 (HMO)", outcome: "approved", date: "2025-03-10", area: postcode, reference: "PA/2025/0142" },
    { type: "Flat Conversion", description: "Conversion of dwelling to 2 self-contained flats", outcome: "approved", date: "2024-11-22", area: postcode, reference: "PA/2024/0891" },
    { type: "Flat Conversion", description: "Conversion of house into 3 flats", outcome: "refused", date: "2025-01-05", area: postcode, reference: "PA/2025/0023" },
    { type: "Rear Extension", description: "Single-storey rear extension 4m", outcome: "approved", date: "2025-06-18", area: postcode, reference: "PA/2025/0456" },
    { type: "Loft Conversion", description: "Loft conversion with rear dormer", outcome: "approved", date: "2025-02-14", area: postcode, reference: "PA/2025/0087" },
    { type: "Flat Conversion", description: "Conversion of house to 2 flats with rear extension", outcome: "approved", date: "2024-08-30", area: postcode, reference: "PA/2024/0677" },
  ];
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
