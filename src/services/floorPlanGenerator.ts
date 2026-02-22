import type { Scenario } from "@/types/analysis";

export interface RoomDef {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  fill: string;
}

/**
 * Generate a simplified SVG floor plan for a given scenario.
 */
export function generateFloorPlanSVG(scenario: Scenario, floorArea: number): string {
  const rooms = buildRooms(scenario, floorArea);
  const svgWidth = 480;
  const svgHeight = 360;

  const roomSVGs = rooms
    .map(
      (r) => `
    <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="3" fill="${r.fill}" stroke="#334155" stroke-width="1.5"/>
    <text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 4}" text-anchor="middle" font-size="11" font-family="DM Sans, sans-serif" fill="#1e293b">${r.label}</text>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="${svgWidth}" height="${svgHeight}">
  <rect width="${svgWidth}" height="${svgHeight}" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="${svgWidth / 2}" y="24" text-anchor="middle" font-size="13" font-weight="600" font-family="Playfair Display, serif" fill="#0f172a">${scenario.name} — Optimised Layout</text>
  <g transform="translate(20, 40)">${roomSVGs}</g>
  <text x="${svgWidth / 2}" y="${svgHeight - 8}" text-anchor="middle" font-size="9" fill="#94a3b8" font-family="DM Sans, sans-serif">Indicative layout — not to scale</text>
</svg>`;
}

export function buildRooms(scenario: Scenario, floorArea: number): RoomDef[] {
  const w = 440;
  const h = 280;

  if (scenario.unitsCount === 1) {
    return [
      { x: 0, y: 0, w: w * 0.45, h: h * 0.55, label: "Living Room", fill: "#e0f2fe" },
      { x: w * 0.45 + 4, y: 0, w: w * 0.55 - 4, h: h * 0.35, label: "Kitchen / Diner", fill: "#fef3c7" },
      { x: w * 0.45 + 4, y: h * 0.35 + 4, w: w * 0.27, h: h * 0.2, label: "Bath", fill: "#d1fae5" },
      { x: w * 0.72 + 8, y: h * 0.35 + 4, w: w * 0.28 - 8, h: h * 0.2, label: "WC", fill: "#d1fae5" },
      { x: 0, y: h * 0.55 + 4, w: w * 0.35, h: h * 0.45 - 4, label: "Bedroom 1", fill: "#ede9fe" },
      { x: w * 0.35 + 4, y: h * 0.55 + 4, w: w * 0.32, h: h * 0.45 - 4, label: "Bedroom 2", fill: "#ede9fe" },
      { x: w * 0.67 + 8, y: h * 0.55 + 4, w: w * 0.33 - 8, h: h * 0.45 - 4, label: "Bedroom 3", fill: "#ede9fe" },
    ];
  }

  if (scenario.unitsCount === 2) {
    const unitH = h * 0.47;
    return [
      // Unit 1
      { x: 0, y: 0, w: w * 0.5, h: unitH, label: "Unit 1 — Living/Kitchen", fill: "#e0f2fe" },
      { x: w * 0.5 + 4, y: 0, w: w * 0.3, h: unitH, label: "Bedroom", fill: "#ede9fe" },
      { x: w * 0.8 + 8, y: 0, w: w * 0.2 - 8, h: unitH, label: "Bath", fill: "#d1fae5" },
      // Divider
      // Unit 2
      { x: 0, y: unitH + 16, w: w * 0.4, h: unitH, label: "Unit 2 — Living", fill: "#fef3c7" },
      { x: w * 0.4 + 4, y: unitH + 16, w: w * 0.25, h: unitH, label: "Bed 1", fill: "#ede9fe" },
      { x: w * 0.65 + 8, y: unitH + 16, w: w * 0.2, h: unitH, label: "Bed 2", fill: "#ede9fe" },
      { x: w * 0.85 + 12, y: unitH + 16, w: w * 0.15 - 12, h: unitH, label: "Bath", fill: "#d1fae5" },
    ];
  }

  // 3+ units
  const unitH = Math.floor((h - (scenario.unitsCount - 1) * 8) / scenario.unitsCount);
  const rooms: RoomDef[] = [];
  for (let i = 0; i < scenario.unitsCount; i++) {
    const y = i * (unitH + 8);
    rooms.push(
      { x: 0, y, w: w * 0.45, h: unitH, label: `Unit ${i + 1} — Living/Kitchen`, fill: i % 2 === 0 ? "#e0f2fe" : "#fef3c7" },
      { x: w * 0.45 + 4, y, w: w * 0.35, h: unitH, label: "Bedroom", fill: "#ede9fe" },
      { x: w * 0.8 + 8, y, w: w * 0.2 - 8, h: unitH, label: "Bath", fill: "#d1fae5" }
    );
  }
  return rooms;
}
