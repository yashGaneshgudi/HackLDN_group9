import { useMemo } from "react";
import * as THREE from "three";
import { WALL_THICKNESS, FLOOR_Y, M_TO_3D } from "./constants";
import type { WallLine } from "@/services/api";

export default function FloorPlane({ walls }: { walls: WallLine[] }) {
  const bounds = useMemo(() => {
    if (walls.length === 0) return null;

    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const w of walls) {
      const x1 = w.x1 * M_TO_3D;
      const z1 = w.y1 * M_TO_3D;
      const x2 = w.x2 * M_TO_3D;
      const z2 = w.y2 * M_TO_3D;
      minX = Math.min(minX, x1, x2);
      minZ = Math.min(minZ, z1, z2);
      maxX = Math.max(maxX, x1, x2);
      maxZ = Math.max(maxZ, z1, z2);
    }

    const pad = WALL_THICKNESS / 2;
    return {
      x: (minX + maxX) / 2,
      z: (minZ + maxZ) / 2,
      w: maxX - minX + pad * 2,
      h: maxZ - minZ + pad * 2,
    };
  }, [walls]);

  if (!bounds) return null;

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[bounds.x, FLOOR_Y + 0.003, bounds.z]}
      receiveShadow
    >
      <planeGeometry args={[bounds.w, bounds.h]} />
      <meshStandardMaterial color="#e8ecf1" side={THREE.DoubleSide} />
    </mesh>
  );
}
