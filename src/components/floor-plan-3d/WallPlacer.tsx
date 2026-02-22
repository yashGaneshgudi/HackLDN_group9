import { useState, useCallback, useMemo } from "react";
import * as THREE from "three";
import { ThreeEvent } from "@react-three/fiber";
import { WALL_HEIGHT, WALL_THICKNESS, FLOOR_Y, M_TO_3D } from "./constants";
import type { WallLine } from "@/services/api";

export type PlacementMode = "wall" | "l-corner";

interface WallPlacerProps {
  mode: PlacementMode;
  floor: number;
  pendingWalls: WallLine[];
  onPlace: (walls: WallLine[]) => void;
}

type Point = [x: number, z: number];

function snapToAxis(start: Point, end: Point): Point {
  const dx = Math.abs(end[0] - start[0]);
  const dz = Math.abs(end[1] - start[1]);
  return dx >= dz
    ? [end[0], start[1]]
    : [start[0], end[1]];
}

function toWall(p1: Point, p2: Point, floor: number): WallLine {
  return {
    x1: p1[0] / M_TO_3D,
    y1: p1[1] / M_TO_3D,
    x2: p2[0] / M_TO_3D,
    y2: p2[1] / M_TO_3D,
    floor,
  };
}

const PREVIEW_COLOR = new THREE.Color("#22c55e");

function PreviewWall({ x1, z1, x2, z2 }: { x1: number; z1: number; x2: number; z2: number }) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.sqrt(dx * dx + dz * dz);
  if (length < 0.1) return null;

  return (
    <mesh
      position={[(x1 + x2) / 2, FLOOR_Y + WALL_HEIGHT / 2, (z1 + z2) / 2]}
      rotation={[0, Math.atan2(dx, dz), 0]}
    >
      <boxGeometry args={[WALL_THICKNESS * 1.5, WALL_HEIGHT, length]} />
      <meshStandardMaterial color={PREVIEW_COLOR} transparent opacity={0.5} />
    </mesh>
  );
}

function PendingWallMesh({ wall }: { wall: WallLine }) {
  const x1 = wall.x1 * M_TO_3D;
  const z1 = wall.y1 * M_TO_3D;
  const x2 = wall.x2 * M_TO_3D;
  const z2 = wall.y2 * M_TO_3D;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.sqrt(dx * dx + dz * dz);
  if (length < 0.1) return null;

  return (
    <mesh
      position={[(x1 + x2) / 2, FLOOR_Y + WALL_HEIGHT / 2, (z1 + z2) / 2]}
      rotation={[0, Math.atan2(dx, dz), 0]}
      castShadow
    >
      <boxGeometry args={[WALL_THICKNESS * 1.5, WALL_HEIGHT, length]} />
      <meshStandardMaterial color={PREVIEW_COLOR} transparent opacity={0.7} />
    </mesh>
  );
}

function CursorDot({ x, z }: { x: number; z: number }) {
  return (
    <mesh position={[x, FLOOR_Y + 0.05, z]}>
      <sphereGeometry args={[0.15, 16, 16]} />
      <meshStandardMaterial color={PREVIEW_COLOR} emissive={PREVIEW_COLOR} emissiveIntensity={0.3} />
    </mesh>
  );
}

export default function WallPlacer({ mode, floor, pendingWalls, onPlace }: WallPlacerProps) {
  const [step, setStep] = useState(0);
  const [points, setPoints] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);

  const handlePointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setCursor([e.point.x, e.point.z]);
  }, []);

  const handleClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const pt: Point = [e.point.x, e.point.z];

    if (mode === "wall") {
      if (step === 0) {
        setPoints([pt]);
        setStep(1);
      } else {
        const snapped = snapToAxis(points[0], pt);
        onPlace([toWall(points[0], snapped, floor)]);
        setStep(0);
        setPoints([]);
      }
    } else {
      if (step === 0) {
        setPoints([pt]);
        setStep(1);
      } else if (step === 1) {
        const snapped = snapToAxis(points[0], pt);
        setPoints([points[0], snapped]);
        setStep(2);
      } else {
        const corner = points[0];
        const firstEnd = points[1];
        const isFirstH = Math.abs(firstEnd[0] - corner[0]) > Math.abs(firstEnd[1] - corner[1]);
        const secondEnd: Point = isFirstH
          ? [corner[0], pt[1]]
          : [pt[0], corner[1]];

        onPlace([
          toWall(corner, firstEnd, floor),
          toWall(corner, secondEnd, floor),
        ]);
        setStep(0);
        setPoints([]);
      }
    }
  }, [mode, step, points, floor, onPlace]);

  const previews = useMemo(() => {
    if (!cursor) return null;
    const els: JSX.Element[] = [];

    if (step === 1 && points.length >= 1) {
      const snapped = snapToAxis(points[0], cursor);
      els.push(
        <PreviewWall key="p1" x1={points[0][0]} z1={points[0][1]} x2={snapped[0]} z2={snapped[1]} />,
      );
    }

    if (mode === "l-corner" && step === 2 && points.length >= 2) {
      els.push(
        <PreviewWall key="p1" x1={points[0][0]} z1={points[0][1]} x2={points[1][0]} z2={points[1][1]} />,
      );
      const isFirstH = Math.abs(points[1][0] - points[0][0]) > Math.abs(points[1][1] - points[0][1]);
      const secondEnd: Point = isFirstH
        ? [points[1][0], cursor[1]]
        : [cursor[0], points[1][1]];
      els.push(
        <PreviewWall key="p2" x1={points[1][0]} z1={points[1][1]} x2={secondEnd[0]} z2={secondEnd[1]} />,
      );
    }

    return els;
  }, [mode, step, points, cursor]);

  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, FLOOR_Y + 0.002, 0]}
        onPointerMove={handlePointerMove}
        onClick={handleClick}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial visible={false} side={THREE.DoubleSide} />
      </mesh>

      {cursor && step === 0 && <CursorDot x={cursor[0]} z={cursor[1]} />}
      {points.map((p, i) => (
        <CursorDot key={`pt-${i}`} x={p[0]} z={p[1]} />
      ))}
      {previews}

      {pendingWalls.map((w, i) => (
        <PendingWallMesh key={`pending-${i}`} wall={w} />
      ))}
    </>
  );
}
