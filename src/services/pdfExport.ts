import jsPDF from "jspdf";
import type { Analysis, Scenario, ScenarioResult } from "@/types/analysis";
import type { SearchListing, AreaPricesResponse, RentStatsResponse, PlanningBreakdownResponse } from "@/services/api";

const fmt = (n: number) => `£${n.toLocaleString()}`;
const fmtPct = (n: number) => `${n.toFixed(1)}%`;

export function generatePDF(analysis: Analysis) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pw = doc.internal.pageSize.getWidth();
  let y = 20;

  const addLine = (text: string, size = 10, bold = false) => {
    if (y > 270) { doc.addPage(); y = 20; }
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.text(text, 15, y);
    y += size * 0.5 + 2;
  };

  const addDivider = () => {
    y += 2;
    doc.setDrawColor(200);
    doc.line(15, y, pw - 15, y);
    y += 6;
  };

  // ── Header ──
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text("LotLens", 15, y);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("Investment Summary Report", pw - 15, y, { align: "right" });
  y += 10;

  addLine(`Property: ${analysis.property.address}, ${analysis.property.postcode}`, 14, true);
  addLine(`Guide Price: ${fmt(analysis.property.guidePrice)}`, 11);
  addLine(`Type: ${analysis.property.propertyType} · ${analysis.property.bedrooms} bed / ${analysis.property.bathrooms} bath`, 10);
  if (analysis.property.floorArea) addLine(`Floor Area: ${analysis.property.floorArea} m²`, 10);
  addDivider();

  // ── Assumptions ──
  addLine("Assumptions", 13, true);
  const a = analysis.assumptions;
  const metric = a.targetMetric === "yield" ? "Net Yield" : a.targetMetric === "roi" ? "ROI" : "Cashflow";
  addLine(`Target: ${metric} ${a.targetMetric === "cashflow" ? fmt(a.targetValue) + "/mo" : fmtPct(a.targetValue)}`);
  addLine(`Financing: ${a.financing === "mortgage" ? `Mortgage (LTV ${a.mortgage?.ltv}%, Rate ${a.mortgage?.rate}%, ${a.mortgage?.term}yr)` : "Cash"}`);
  addLine(`Fees: Stamp Duty ${fmt(a.stampDuty)} · Auction ${fmt(a.auctionFees)} · Legal ${fmt(a.legalFees)}`);
  addLine(`Renovation Level: ${a.renovationLevel} · Timeline: ${a.timelineMonths} months · Contingency: ${a.contingencyPercent}%`);
  addLine(`Occupancy: ${a.occupancyPercent}% · Void Weeks: ${a.voidWeeks} · Operating Costs: ${a.operatingCostPercent}%`);
  addDivider();

  // ── Scenario Comparison Table ──
  addLine("Scenario Comparison", 13, true);
  y += 2;

  const enabled = analysis.scenarios.filter((s) => s.enabled);
  const headers = ["Scenario", "Units", "Reno Cost", "Yield", "ROI", "Cashflow", "MAX BID"];
  const colW = [42, 14, 28, 18, 18, 22, 28];
  let cx = 15;

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  headers.forEach((h, i) => { doc.text(h, cx, y); cx += colW[i]; });
  y += 5;

  doc.setFont("helvetica", "normal");
  enabled.forEach((s) => {
    if (y > 270) { doc.addPage(); y = 20; }
    const r = analysis.results.find((r) => r.scenarioId === s.id);
    if (!r) return;
    cx = 15;
    const vals = [
      s.name,
      String(s.unitsCount),
      `${fmt(s.renovationCostLow)}–${fmt(s.renovationCostHigh)}`,
      fmtPct(r.yieldPercent),
      fmtPct(r.roiPercent),
      fmt(r.monthlyCashflow) + "/mo",
      fmt(r.maxBid),
    ];
    vals.forEach((v, i) => { doc.text(v, cx, y); cx += colW[i]; });
    y += 5;
  });
  addDivider();

  // ── Selected scenario detail ──
  const selectedId = analysis.selectedScenarioId ?? (enabled.length > 0 ? enabled[0].id : null);
  const selScenario = enabled.find((s) => s.id === selectedId);
  const selResult = analysis.results.find((r) => r.scenarioId === selectedId);

  if (selScenario && selResult) {
    addLine(`Selected Scenario: ${selScenario.name}`, 13, true);
    addLine(`${selScenario.description}`);
    addLine(`Works: ${selScenario.worksSummary}`);
    addLine(`Layout: ${selScenario.layoutNotes}`);
    addLine(`Likelihood: ${selScenario.likelihoodScore}/100`);
    y += 3;
    addLine("Financial Summary", 11, true);
    addLine(`Gross Annual Rent: ${fmt(selResult.grossAnnualRent)} – ${fmt(selResult.grossAnnualRentHigh)}`);
    addLine(`Occupancy-Adjusted Rent: ${fmt(selResult.occupancyAdjustedRent)}`);
    addLine(`Operating Costs: ${fmt(selResult.operatingCosts)}`);
    addLine(`NOI: ${fmt(selResult.noi)}`);
    addLine(`Total Project Cost: ${fmt(selResult.totalProjectCost)}`);
    addLine(`Net Yield: ${fmtPct(selResult.yieldPercent)} · ROI: ${fmtPct(selResult.roiPercent)} · Cashflow: ${fmt(selResult.monthlyCashflow)}/mo`);
    y += 3;
    addLine("MAX BID Recommendation", 12, true);
    addLine(`MAX BID: ${fmt(selResult.maxBid)}`, 14, true);
    addLine(`Sensitivity Range: ${fmt(selResult.maxBidLow)} – ${fmt(selResult.maxBidHigh)}`);
    addDivider();
  }

  // ── Footer ──
  addLine(`Generated: ${new Date().toLocaleString()}`, 8);
  addLine("Estimates only — not financial advice. LotLens uses heuristic models and mock data.", 7);

  doc.save(`${analysis.name.replace(/\s+/g, "_")}_Report.pdf`);
}


// ─── Property Report PDF ────────────────────────────────────────────

export interface PropertyPDFData {
  listing: SearchListing;
  areaPrices: AreaPricesResponse | null;
  rentStats: RentStatsResponse | null;
  planningData: PlanningBreakdownResponse | null;
}

function addImageToPdf(
  doc: jsPDF,
  dataUri: string,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
): number {
  try {
    const format = dataUri.includes("image/png") ? "PNG" : "JPEG";
    doc.addImage(dataUri, format, x, y, maxW, maxH, undefined, "FAST");
    return maxH;
  } catch {
    return 0;
  }
}

export function generatePropertyPDF(data: PropertyPDFData) {
  const { listing, areaPrices, rentStats, planningData } = data;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pw = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentW = pw - margin * 2;
  let y = 20;

  const ensureSpace = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage();
      y = 20;
    }
  };

  const addLine = (text: string, size = 10, bold = false) => {
    ensureSpace(size * 0.5 + 4);
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    const lines = doc.splitTextToSize(text, contentW);
    doc.text(lines, margin, y);
    y += lines.length * (size * 0.45 + 1) + 2;
  };

  const addDivider = () => {
    y += 2;
    doc.setDrawColor(200);
    doc.line(margin, y, pw - margin, y);
    y += 6;
  };

  const addKeyValue = (label: string, value: string) => {
    ensureSpace(8);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120);
    doc.text(label, margin, y);
    doc.setTextColor(0);
    doc.setFont("helvetica", "bold");
    doc.text(value, margin + 55, y);
    doc.setFont("helvetica", "normal");
    y += 5;
  };

  // ── Header ──
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(0);
  doc.text("LotLens", margin, y);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(120);
  doc.text("Property Report", pw - margin, y, { align: "right" });
  doc.text(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), pw - margin, y + 5, { align: "right" });
  doc.setTextColor(0);
  y += 14;

  addDivider();

  // ── Property Details ──
  addLine(listing.address || "Unknown Address", 16, true);
  if (listing.postcode) addLine(listing.postcode, 11);
  y += 2;

  const guideNumeric = listing.price
    ? parseInt(listing.price.replace(/[^0-9]/g, ""), 10) || null
    : null;
  const displayPrice = listing.price
    ?.replace(/^\*?Guide\s*\|\s*/i, "")
    .replace(/\(plus fees\)/i, "")
    .trim();

  addKeyValue("Starting Bid Price", displayPrice || "N/A");
  if (listing.plusFees) {
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text("Plus fees", margin + 55, y - 1);
    doc.setTextColor(0);
    y += 3;
  }

  const rating = listing.planningRating;
  if (rating.percentage !== null) {
    addKeyValue("Planning Approval Rate", `${rating.percentage}%`);
    if (rating.ratio) addKeyValue("Approved / Total (500m)", rating.ratio);
  }

  if (listing.url) {
    addKeyValue("Listing URL", listing.url);
  }

  addDivider();

  // ── 3D Property Views (2 views) ──
  const view1 = listing.images[0]?.data ?? listing.floorPlans[0]?.data;
  const view2 = listing.floorPlans[0]?.data ?? listing.images[1]?.data ?? listing.images[0]?.data;
  if (view1) {
    addLine("3D Property Views", 13, true);
    addLine("View 1 and View 2 — property and layout", 9);
    y += 2;
    const imgW = (contentW - 4) / 2;
    const imgH = 50;
    ensureSpace(imgH + 10);
    addImageToPdf(doc, view1, margin, y, imgW, imgH);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100);
    doc.text("View 1", margin, y + imgH + 4);
    doc.setTextColor(0);
    if (view2) {
      addImageToPdf(doc, view2, margin + imgW + 4, y, imgW, imgH);
      doc.setFontSize(8);
      doc.setTextColor(100);
      doc.text("View 2", margin + imgW + 4, y + imgH + 4);
      doc.setTextColor(0);
    }
    y += imgH + 10;
    addDivider();
  }

  // ── Property Images (additional) ──
  if (listing.images.length > 2) {
    addLine("More Property Images", 11, true);
    y += 2;
    const imgW = (contentW - 4) / 2;
    const imgH = 40;
    for (let i = 2; i < Math.min(listing.images.length, 6); i += 2) {
      ensureSpace(imgH + 4);
      addImageToPdf(doc, listing.images[i].data, margin, y, imgW, imgH);
      if (i + 1 < listing.images.length)
        addImageToPdf(doc, listing.images[i + 1].data, margin + imgW + 4, y, imgW, imgH);
      y += imgH + 4;
    }
    y += 2;
    addDivider();
  }

  // Full-width floor plan only when we have floor plan but no images (so not in 2-view)
  if (listing.floorPlans.length > 0 && listing.images.length === 0) {
    addLine("Floor Plan", 13, true);
    y += 2;
    ensureSpace(80);
    addImageToPdf(doc, listing.floorPlans[0].data, margin, y, contentW, 75);
    y += 78;
    addDivider();
  }

  // ── Area Average Price ──
  if (areaPrices && areaPrices.count > 0) {
    addLine("Area Price Statistics", 13, true);
    y += 1;
    addKeyValue("Area", `${areaPrices.area} (${areaPrices.level})`);
    if (areaPrices.avgPrice) addKeyValue("Average Price", fmt(areaPrices.avgPrice));
    if (areaPrices.medianPrice) addKeyValue("Median Price", fmt(areaPrices.medianPrice));
    if (areaPrices.minPrice) addKeyValue("Min Price", fmt(areaPrices.minPrice));
    if (areaPrices.maxPrice) addKeyValue("Max Price", fmt(areaPrices.maxPrice));
    addKeyValue("Recorded Sales", areaPrices.count.toLocaleString());

    if (guideNumeric != null && areaPrices.avgPrice != null && areaPrices.avgPrice >= 1000) {
      const pct = guideNumeric < areaPrices.avgPrice
        ? ((areaPrices.avgPrice - guideNumeric) / areaPrices.avgPrice) * 100
        : ((guideNumeric - areaPrices.avgPrice) / areaPrices.avgPrice) * 100;
      const diff = pct <= 90
        ? (guideNumeric < areaPrices.avgPrice
          ? `${Math.min(Math.round(pct), 999)}% below area average`
          : `${Math.min(Math.round(pct), 999)}% above area average`)
        : null;
      if (diff != null) addKeyValue("vs Area Average", diff);
    }

    if (areaPrices.byType && areaPrices.byType.length > 0) {
      y += 3;
      addLine("Price Breakdown by Property Type", 11, true);
      y += 1;

      ensureSpace(10);
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(80);
      const cols = [margin, margin + 36, margin + 66, margin + 90, margin + 114, margin + 138];
      ["Type", "Avg Price", "Median", "Min", "Max", "Sales"].forEach((h, i) => doc.text(h, cols[i], y));
      doc.setTextColor(0);
      y += 5;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      for (const bt of areaPrices.byType) {
        ensureSpace(6);
        doc.text(bt.type, cols[0], y);
        doc.text(fmt(bt.avgPrice), cols[1], y);
        doc.text(fmt(bt.medianPrice), cols[2], y);
        doc.text(fmt(bt.minPrice), cols[3], y);
        doc.text(fmt(bt.maxPrice), cols[4], y);
        doc.text(bt.count.toLocaleString(), cols[5], y);
        y += 5;
      }
    }

    y += 2;
    doc.setFontSize(7);
    doc.setTextColor(140);
    doc.text("Source: HM Land Registry", margin, y);
    doc.setTextColor(0);
    y += 4;
    addDivider();
  }

  // ── Rent Statistics ──
  if (rentStats && rentStats.mean) {
    addLine("Rent Statistics", 13, true);
    y += 1;
    addKeyValue("Area", rentStats.area);
    if (rentStats.region) addKeyValue("Region", rentStats.region);
    addKeyValue("Average Rent", `${fmt(rentStats.mean)}/mo`);
    if (rentStats.median) addKeyValue("Median Rent", `${fmt(rentStats.median)}/mo`);
    if (rentStats.lowerQuartile) addKeyValue("Lower Quartile", `${fmt(rentStats.lowerQuartile)}/mo`);
    if (rentStats.upperQuartile) addKeyValue("Upper Quartile", `${fmt(rentStats.upperQuartile)}/mo`);

    if (rentStats.byBedroom.length > 0) {
      y += 3;
      addLine("Rent by Bedroom Type", 11, true);
      y += 1;

      ensureSpace(10);
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(80);
      const rcols = [margin, margin + 42, margin + 72, margin + 96, margin + 120];
      ["Bedroom Type", "Mean", "Median", "Lower Q", "Upper Q"].forEach((h, i) => doc.text(h, rcols[i], y));
      doc.setTextColor(0);
      y += 5;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      for (const br of rentStats.byBedroom) {
        ensureSpace(6);
        doc.text(br.type, rcols[0], y);
        doc.text(br.mean ? `${fmt(br.mean)}/mo` : "–", rcols[1], y);
        doc.text(br.median ? `${fmt(br.median)}/mo` : "–", rcols[2], y);
        doc.text(br.lowerQuartile ? `${fmt(br.lowerQuartile)}` : "–", rcols[3], y);
        doc.text(br.upperQuartile ? `${fmt(br.upperQuartile)}` : "–", rcols[4], y);
        y += 5;
      }
    }

    y += 2;
    doc.setFontSize(7);
    doc.setTextColor(140);
    doc.text("Source: ONS Private Rental Market Statistics (Oct 2022 – Sep 2023)", margin, y);
    doc.setTextColor(0);
    y += 4;
    addDivider();
  }

  // ── Planning Application Breakdown (always include section) ──
  addLine("Planning Application Breakdown", 13, true);
  if (planningData && planningData.totalApplications > 0) {
    const top5ByCount = planningData.categories
      .filter((c) => c.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    const top3ByApproval = planningData.categories
      .filter((c) => c.total > 0)
      .sort((a, b) => b.approvalRate - a.approvalRate)
      .slice(0, 3);

    if (top5ByCount.length > 0) {
      const barHeight = 12;
      const labelW = 55;
      const chartW = contentW - labelW - 30;

      ensureSpace(50);
      addLine("Planning Application Breakdown", 13, true);
      addLine(
        `Near ${planningData.postcode} · ${planningData.overallApprovalRate}% overall approval`,
        9,
      );
      y += 2;

      addLine(`Top ${top5ByCount.length} Categories by Volume`, 10, true);
      y += 2;

      const maxTotal = Math.max(...top5ByCount.map((c) => c.total), 1);
      const barX = margin + labelW;

      for (const cat of top5ByCount) {
        ensureSpace(barHeight + 6);

        doc.setFontSize(7);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(0);
        const nameLines = doc.splitTextToSize(cat.name, labelW - 4);
        doc.text(nameLines, margin, y + barHeight / 2);

        const fullW = (cat.total / maxTotal) * chartW;
        const approvedW = cat.total > 0 ? (cat.approved / cat.total) * fullW : 0;
        const rejectedW = cat.total > 0 ? (cat.notApproved / cat.total) * fullW : 0;
        const pendingW = fullW - approvedW - rejectedW;

        let bx = barX;
        if (approvedW > 0) {
          doc.setFillColor(34, 197, 94);
          doc.rect(bx, y - 2, approvedW, barHeight, "F");
          bx += approvedW;
        }
        if (rejectedW > 0) {
          doc.setFillColor(239, 68, 68);
          doc.rect(bx, y - 2, rejectedW, barHeight, "F");
          bx += rejectedW;
        }
        if (pendingW > 0.5) {
          doc.setFillColor(161, 161, 170);
          doc.rect(bx, y - 2, pendingW, barHeight, "F");
        }

        doc.setFontSize(7);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(60);
        doc.text(`${cat.total} total · ${cat.approvalRate}%`, barX + fullW + 2, y + barHeight / 2);
        doc.setTextColor(0);

        y += barHeight + 4;
      }

      y += 2;
      doc.setFontSize(7);
      doc.setFont("helvetica", "normal");
      const legendY = y;
      doc.setFillColor(34, 197, 94);
      doc.rect(margin, legendY - 3, 6, 3, "F");
      doc.setTextColor(60);
      doc.text("Approved", margin + 8, legendY);
      doc.setFillColor(239, 68, 68);
      doc.rect(margin + 32, legendY - 3, 6, 3, "F");
      doc.text("Rejected", margin + 40, legendY);
      doc.setFillColor(161, 161, 170);
      doc.rect(margin + 64, legendY - 3, 6, 3, "F");
      doc.text("Pending", margin + 72, legendY);
      doc.setTextColor(0);
      y += 8;
    }

    if (top3ByApproval.length > 0) {
      ensureSpace(40);
      addLine("Top 3 Highest Approval Rate", 10, true);
      y += 2;

      const progressBarW = contentW - 60;
      for (let i = 0; i < top3ByApproval.length; i++) {
        const cat = top3ByApproval[i];
        ensureSpace(14);

        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(79, 70, 229);
        doc.text(`${i + 1}`, margin, y + 4);

        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(0);
        doc.text(cat.name, margin + 8, y + 1);

        doc.setFontSize(8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(120);
        doc.text(`${cat.approved}/${cat.total}`, pw - margin, y + 1, { align: "right" });

        y += 5;
        const barW = progressBarW;
        const barH = 3;
        doc.setFillColor(230, 230, 230);
        doc.roundedRect(margin + 8, y, barW, barH, 1.5, 1.5, "F");
        const filledW = (cat.approvalRate / 100) * barW;
        doc.setFillColor(34, 197, 94);
        doc.roundedRect(margin + 8, y, filledW, barH, 1.5, 1.5, "F");

        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(34, 150, 80);
        doc.text(`${cat.approvalRate}%`, margin + 8 + barW + 3, y + 3);
        doc.setTextColor(0);

        y += 8;
      }
    }

    y += 2;
    doc.setFontSize(7);
    doc.setTextColor(140);
    doc.text("AI-categorised from Ibex planning data within 500m. Categories are approximate.", margin, y);
    doc.setTextColor(0);
    y += 4;
  } else {
    addLine("No planning application data available for this area.", 9);
    doc.setFontSize(7);
    doc.setTextColor(140);
    doc.text("Data from Ibex planning API within 500m of property.", margin, y);
    doc.setTextColor(0);
    y += 6;
  }
  addDivider();

  // ── Footer ──
  ensureSpace(12);
  doc.setFontSize(8);
  doc.setTextColor(140);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  y += 4;
  doc.text("Estimates only — not financial advice. Data sourced from public records.", margin, y);
  doc.setTextColor(0);

  const filename = (listing.address || "property")
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .replace(/\s+/g, "_")
    .substring(0, 50);
  doc.save(`${filename}_Report.pdf`);
}
