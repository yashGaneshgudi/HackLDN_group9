

# AuctionYield — Property Auction Investment Analyzer

## Overview
A client-side property investment analysis tool that helps auction buyers determine their maximum bid based on renovation scenarios, rental yields, and occupancy modeling. No authentication — works instantly with localStorage persistence.

---

## Phase 1: Foundation & Landing Page

- **Landing page** with hero section, "Analyze an Auction Property" CTA, how-it-works explainer (3-step visual), data source disclaimers, and a "Try Demo" button that loads a seeded example analysis
- **App shell** with clean navigation: Landing → New Analysis → Saved Analyses
- **Local storage service** for persisting all analyses (with import/export JSON helpers)
- **Mock data adapters layer** — comps, rent, council approvals APIs with realistic London/UK sample data, designed to be swappable for real APIs later

## Phase 2: New Analysis Wizard (Steps A & B)

- **Step A — Property Input**: Address/postcode, listing URL, guide price, property type selector, beds/baths, multi-image upload (stored as base64 in localStorage), optional floor plan upload, optional floor area (m²)
- **Step B — Targets & Assumptions**: Target metric picker (Yield % / ROI % / Monthly Cashflow), financing toggle (cash vs mortgage with LTV/rate/term inputs), stamp duty & fees with editable UK defaults, renovation level selector (light/medium/full/conversion), timeline months, occupancy model (% and void weeks), operating cost % (default 15%)
- Progress stepper UI showing all 5 steps

## Phase 3: Scenario Generation (Step C)

- **"Generate Scenarios" button** that produces 2–5 scenario cards using heuristics based on property type, size, bedroom count, local rent data (from mock), and council approval patterns (from mock)
- Each card shows: scenario name, works summary, estimated renovation cost range, timeline, and a likelihood score (0–100) with explanation bullets
- Users can toggle scenarios on/off for the results step

## Phase 4: Results Dashboard (Step D)

- **Per-scenario financial breakdown**: gross rent range, occupancy-adjusted rent, operating costs, NOI, total project cost, yield/ROI/cashflow summary
- **MAX BID algorithm**: solves for the purchase price where the user's target metric is met, with sensitivity bands (±10% rent, ±15% renovation cost)
- **"Best scenario" highlight** with a composite score
- **Live assumption editing** — adjust any input and results recalculate instantly
- **Charts** (using Recharts): scenario comparison bar charts for MAX BID and Yield/ROI, plus a sensitivity mini-chart

## Phase 5: Concept Pack (Step E)

- **Floor plan viewer**: simplified SVG placeholder showing optimized layout for selected scenario
- **3D render gallery**: labeled placeholder images representing exterior/interior concept views
- **PDF export**: generates a full "Investment Summary" report with property summary, photos, assumptions table, scenario comparison, selected scenario detail, MAX BID + sensitivity, render placeholders, and timestamp/disclaimers

## Phase 6: Saved Analyses & Polish

- **Saved Analyses page**: list all locally stored analyses with duplicate, rename, delete actions
- **Export/Import JSON**: download any analysis as JSON, import from file to move between devices
- **Demo seeding**: "Try Demo" button on landing page loads a complete pre-filled London property example with all scenarios and results
- **Responsive design** for desktop and tablet use
- **Disclaimers** throughout: "Estimates only — not financial advice"

