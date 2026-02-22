import type { Assumptions, Scenario, ScenarioResult } from "@/types/analysis";
import { fetchRentEstimates } from "@/services/mockData";

/**
 * Calculate full financial results for each enabled scenario.
 */
export async function calculateResults(
  scenarios: Scenario[],
  assumptions: Assumptions,
  guidePrice: number,
  postcode: string,
  propertyType: string
): Promise<ScenarioResult[]> {
  const rents = await fetchRentEstimates(postcode, propertyType);
  const enabled = scenarios.filter((s) => s.enabled);

  const results = enabled.map((scenario) => {
    const renoCostMid = (scenario.renovationCostLow + scenario.renovationCostHigh) / 2;
    const contingency = renoCostMid * (assumptions.contingencyPercent / 100);
    const fees = assumptions.stampDuty + assumptions.auctionFees + assumptions.legalFees;
    const totalProjectCost = guidePrice + fees + renoCostMid + contingency;

    // Estimate rent per unit from mock data
    const bedsPerUnit = scenario.unitsCount === 1 ? 3 : scenario.unitsCount === 2 ? 1.5 : 1;
    const rentMatch = rents.find((r) => r.bedrooms === Math.round(bedsPerUnit)) ?? rents[1];
    const monthlyRentPerUnit = rentMatch?.monthlyRentMid ?? 900;
    const monthlyRentHighPerUnit = rentMatch?.monthlyRentHigh ?? 1100;

    const grossAnnualRent = monthlyRentPerUnit * scenario.unitsCount * 12;
    const grossAnnualRentHigh = monthlyRentHighPerUnit * scenario.unitsCount * 12;

    const occupancyFactor = assumptions.occupancyPercent / 100;
    const occupancyAdjustedRent = grossAnnualRent * occupancyFactor;

    const operatingCosts = occupancyAdjustedRent * (assumptions.operatingCostPercent / 100);
    const noi = occupancyAdjustedRent - operatingCosts;

    const yieldPercent = totalProjectCost > 0 ? (noi / totalProjectCost) * 100 : 0;

    // ROI: (noi - mortgage payments) / cash invested * 100
    let annualMortgagePayment = 0;
    let cashInvested = totalProjectCost;
    if (assumptions.financing === "mortgage" && assumptions.mortgage) {
      const loanAmount = guidePrice * (assumptions.mortgage.ltv / 100);
      cashInvested = totalProjectCost - loanAmount;
      annualMortgagePayment = calcAnnualMortgagePayment(loanAmount, assumptions.mortgage.rate, assumptions.mortgage.term);
    }
    const roiPercent = cashInvested > 0 ? ((noi - annualMortgagePayment) / cashInvested) * 100 : 0;
    const monthlyCashflow = (noi - annualMortgagePayment) / 12;

    // MAX BID: solve for purchase price where target is met
    const maxBid = solveMaxBid(scenario, assumptions, fees, renoCostMid, contingency, grossAnnualRent, occupancyFactor);
    const maxBidLow = solveMaxBid(scenario, assumptions, fees, renoCostMid * 1.15, contingency * 1.15, grossAnnualRent * 0.9, occupancyFactor);
    const maxBidHigh = solveMaxBid(scenario, assumptions, fees, renoCostMid * 0.85, contingency * 0.85, grossAnnualRent * 1.1, occupancyFactor);

    // Composite score: weighted blend of yield, likelihood, and cashflow positivity
    const compositeScore = Math.round(
      (Math.min(yieldPercent / 10, 1) * 40) +
      (scenario.likelihoodScore / 100 * 35) +
      (monthlyCashflow > 0 ? Math.min(monthlyCashflow / 1000, 1) * 25 : 0)
    );

    return {
      scenarioId: scenario.id,
      grossAnnualRent: Math.round(grossAnnualRent),
      grossAnnualRentHigh: Math.round(grossAnnualRentHigh),
      occupancyAdjustedRent: Math.round(occupancyAdjustedRent),
      operatingCosts: Math.round(operatingCosts),
      noi: Math.round(noi),
      totalProjectCost: Math.round(totalProjectCost),
      yieldPercent: Math.round(yieldPercent * 100) / 100,
      roiPercent: Math.round(roiPercent * 100) / 100,
      monthlyCashflow: Math.round(monthlyCashflow),
      maxBid: Math.round(maxBid),
      maxBidLow: Math.round(maxBidLow),
      maxBidHigh: Math.round(maxBidHigh),
      compositeScore,
    };
  });

  return results;
}

function calcAnnualMortgagePayment(principal: number, annualRate: number, termYears: number): number {
  if (principal <= 0 || annualRate <= 0) return 0;
  const r = annualRate / 100 / 12;
  const n = termYears * 12;
  const monthly = principal * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  return monthly * 12;
}

/**
 * Solve for the maximum purchase price that achieves the user's target metric.
 */
function solveMaxBid(
  scenario: Scenario,
  assumptions: Assumptions,
  fees: number,
  renoCost: number,
  contingency: number,
  grossAnnualRent: number,
  occupancyFactor: number
): number {
  const effectiveRent = grossAnnualRent * occupancyFactor;
  const opCosts = effectiveRent * (assumptions.operatingCostPercent / 100);
  const noi = effectiveRent - opCosts;

  const target = assumptions.targetValue;

  if (assumptions.targetMetric === "yield") {
    // yield = noi / totalCost * 100 => totalCost = noi / (target/100)
    // totalCost = price + fees + reno + contingency => price = totalCost - fees - reno - contingency
    if (target <= 0) return 0;
    const totalCost = noi / (target / 100);
    return Math.max(0, totalCost - fees - renoCost - contingency);
  }

  if (assumptions.targetMetric === "roi") {
    // roi = (noi - mortgagePayments) / cashInvested * 100
    // This is iterative since mortgage depends on price
    // Binary search
    let lo = 0, hi = 2000000;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      const totalCost = mid + fees + renoCost + contingency;
      let annualMortgage = 0;
      let cashIn = totalCost;
      if (assumptions.financing === "mortgage" && assumptions.mortgage) {
        const loan = mid * (assumptions.mortgage.ltv / 100);
        cashIn = totalCost - loan;
        annualMortgage = calcAnnualMortgagePayment(loan, assumptions.mortgage.rate, assumptions.mortgage.term);
      }
      const roi = cashIn > 0 ? ((noi - annualMortgage) / cashIn) * 100 : 0;
      if (roi > target) lo = mid; else hi = mid;
    }
    return Math.max(0, (lo + hi) / 2);
  }

  if (assumptions.targetMetric === "cashflow") {
    // cashflow = (noi - mortgagePayments) / 12 >= target
    // Binary search
    let lo = 0, hi = 2000000;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      let annualMortgage = 0;
      if (assumptions.financing === "mortgage" && assumptions.mortgage) {
        const loan = mid * (assumptions.mortgage.ltv / 100);
        annualMortgage = calcAnnualMortgagePayment(loan, assumptions.mortgage.rate, assumptions.mortgage.term);
      }
      const monthly = (noi - annualMortgage) / 12;
      if (monthly > target) lo = mid; else hi = mid;
    }
    return Math.max(0, (lo + hi) / 2);
  }

  return 0;
}
