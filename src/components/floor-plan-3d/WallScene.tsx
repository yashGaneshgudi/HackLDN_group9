import { useMemo } from "react";
import { OrbitControls } from "@react-three/drei";
import { M_TO_3D, FLOOR_BLOCK_GAP } from "./constants";
import { snapWallEndpoints } from "./utils";
import ShadowLight from "./ShadowLight";
import SpinOnMount from "./SpinOnMount";
import FloorGroup from "./FloorGroup";
import type { WallLine, RoomLabel } from "@/services/api";

function maxCoord(walls: WallLine[], axis: "x" | "y"): number {
  if (walls.length === 0) return 0;
  const values = walls.flatMap((w) =>
    axis === "x" ? [w.x1, w.x2] : [w.y1, w.y2]
  );
  return Math.max(...values) * M_TO_3D;
}

interface WallSceneProps {
  walls: WallLine[];
  labels: RoomLabel[];
  placementActive?: boolean;
}

export default function WallScene({ walls, labels, placementActive }: WallSceneProps) {
  const snapped = useMemo(() => snapWallEndpoints(walls), [walls]);

  const groundWalls = useMemo(() => snapped.filter((w) => (w.floor ?? 0) === 0), [snapped]);
  const firstWalls = useMemo(() => snapped.filter((w) => w.floor === 1), [snapped]);
  const groundLabels = useMemo(() => labels.filter((l) => (l.floor ?? 0) === 0), [labels]);
  const firstLabels = useMemo(() => labels.filter((l) => l.floor === 1), [labels]);

  const groundMaxX = useMemo(() => maxCoord(groundWalls, "x"), [groundWalls]);
  const groundMaxZ = useMemo(() => maxCoord(groundWalls, "y"), [groundWalls]);
  const firstMaxX = useMemo(() => maxCoord(firstWalls, "x"), [firstWalls]);
  const firstMaxZ = useMemo(() => maxCoord(firstWalls, "y"), [firstWalls]);

  const hasFirst = firstWalls.length > 0;
  const firstFloorOffsetX = hasFirst ? groundMaxX + FLOOR_BLOCK_GAP : 0;

  const sceneMaxX = hasFirst ? firstFloorOffsetX + firstMaxX : groundMaxX;
  const sceneMaxZ = Math.max(groundMaxZ, firstMaxZ, 1);
  const cx = sceneMaxX / 2;
  const cz = sceneMaxZ / 2;

  return (
    <>
      <ambientLight intensity={0.6} />
      <ShadowLight position={[15, 20, 10]} />
      <directionalLight position={[-10, 15, -5]} intensity={0.3} />

      <FloorGroup
        walls={groundWalls}
        labels={groundLabels}
        title="Ground floor"
        titleCenterX={groundMaxX / 2}
      />

      {hasFirst && (
        <FloorGroup
          walls={firstWalls}
          labels={firstLabels}
          title="First floor"
          titleCenterX={firstMaxX / 2}
          position={[firstFloorOffsetX, 0, 0]}
        />
      )}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.01, cz]} receiveShadow>
        <planeGeometry args={[Math.max(40, sceneMaxX + 10), Math.max(40, sceneMaxZ + 10)]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>

      <OrbitControls
        makeDefault
        enabled={!placementActive}
        minDistance={5}
        maxDistance={60}
        target={[cx, 0, cz]}
        maxPolarAngle={Math.PI / 2.1}
      />
      <SpinOnMount centerX={cx} centerZ={cz} />
    </>
  );
}
