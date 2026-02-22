import { ROOM_COLORS, SNAP_TOLERANCE } from "./constants";
import type { WallLine } from "@/services/api";

export function labelColor(label: string): string {
  const lower = label.toLowerCase();
  for (const [key, color] of Object.entries(ROOM_COLORS)) {
    if (lower.includes(key)) return color;
  }
  return "#d4d4d8";
}

/**
 * Snap wall endpoints so segments that meet at corners or T-junctions share
 * the same vertex. Uses union-find to cluster nearby endpoints within
 * SNAP_TOLERANCE, then replaces each cluster with its centroid.
 */
export function snapWallEndpoints(walls: WallLine[]): WallLine[] {
  if (walls.length === 0) return walls;

  const byFloor = new Map<number, { wall: WallLine; index: number }[]>();
  walls.forEach((wall, i) => {
    const f = wall.floor ?? 0;
    if (!byFloor.has(f)) byFloor.set(f, []);
    byFloor.get(f)!.push({ wall, index: i });
  });

  const result: WallLine[] = [...walls];

  for (const [, list] of byFloor) {
    const floorWalls = list.map((x) => x.wall);
    const points: { x: number; y: number }[] = [];
    for (const w of floorWalls) {
      points.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
    }

    const n = points.length;
    const parent: number[] = Array.from({ length: n }, (_, i) => i);
    const find = (i: number): number => {
      if (parent[i] !== i) parent[i] = find(parent[i]);
      return parent[i];
    };
    const union = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    const tol2 = SNAP_TOLERANCE * SNAP_TOLERANCE;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        if (dx * dx + dy * dy <= tol2) union(i, j);
      }
    }

    const clusterIndices = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const c = find(i);
      if (!clusterIndices.has(c)) clusterIndices.set(c, []);
      clusterIndices.get(c)!.push(i);
    }

    const centroid = new Map<number, { x: number; y: number }>();
    for (const [, indices] of clusterIndices) {
      const cx = indices.reduce((s, i) => s + points[i].x, 0) / indices.length;
      const cy = indices.reduce((s, i) => s + points[i].y, 0) / indices.length;
      centroid.set(find(indices[0]), { x: cx, y: cy });
    }

    for (let k = 0; k < floorWalls.length; k++) {
      const w = floorWalls[k];
      const p1 = centroid.get(find(2 * k))!;
      const p2 = centroid.get(find(2 * k + 1))!;
      result[list[k].index] = { ...w, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    }
  }

  return result;
}
