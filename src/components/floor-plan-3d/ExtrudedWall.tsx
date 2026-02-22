import { useMemo } from "react";
import * as THREE from "three";
import { WALL_HEIGHT, WALL_THICKNESS, FLOOR_Y, M_TO_3D } from "./constants";
import type { WallLine } from "@/services/api";

const WALL_COLOR = new THREE.Color("#475569");
const MIN_RENDER_LENGTH = 0.3;

export default function ExtrudedWall({ wall }: { wall: WallLine }) {
  const geometry = useMemo(() => {
    const x1 = wall.x1 * M_TO_3D;
    const z1 = wall.y1 * M_TO_3D;
    const x2 = wall.x2 * M_TO_3D;
    const z2 = wall.y2 * M_TO_3D;

    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.sqrt(dx * dx + dz * dz);

    if (length < MIN_RENDER_LENGTH) return null;

    return {
      position: [(x1 + x2) / 2, FLOOR_Y + WALL_HEIGHT / 2, (z1 + z2) / 2] as [number, number, number],
      rotation: [0, Math.atan2(dx, dz), 0] as [number, number, number],
      length,
    };
  }, [wall.x1, wall.y1, wall.x2, wall.y2]);

  if (!geometry) return null;

  return (
    <mesh
      position={geometry.position}
      rotation={geometry.rotation}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[WALL_THICKNESS, WALL_HEIGHT, geometry.length]} />
      <meshStandardMaterial color={WALL_COLOR} transparent opacity={0.7} />
    </mesh>
  );
}
