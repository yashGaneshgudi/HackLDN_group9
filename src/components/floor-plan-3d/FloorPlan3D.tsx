import { Component, Suspense, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Text } from "@react-three/drei";
import ShadowLight from "./ShadowLight";
import WallScene from "./WallScene";
import WallPlacer from "./WallPlacer";
import type { PlacementMode } from "./WallPlacer";
import type { WallLine, RoomLabel } from "@/services/api";

export interface FloorPlan3DProps {
  floorPlanUrl?: string;
  walls?: WallLine[] | null;
  labels?: RoomLabel[] | null;
  analysing?: boolean;
  placementMode?: PlacementMode | null;
  pendingWalls?: WallLine[];
  onWallsPlaced?: (walls: WallLine[]) => void;
}

class CanvasErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(err: unknown) {
    console.error("[3D Renderer]", err);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full aspect-video rounded-lg overflow-hidden border bg-gradient-to-b from-slate-100 to-slate-200 flex items-center justify-center">
          <div className="text-center space-y-3">
            <p className="text-sm font-medium text-muted-foreground">
              3D view encountered an error
            </p>
            <button
              className="text-xs text-primary hover:underline"
              onClick={() => this.setState({ hasError: false })}
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function SceneFallback() {
  return (
    <>
      <ambientLight intensity={0.4} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
    </>
  );
}

function EmptyScene() {
  return (
    <>
      <ambientLight intensity={0.6} />
      <ShadowLight position={[15, 20, 10]} />
      <Text position={[0, 1, 0]} fontSize={0.4} color="#94a3b8" anchorX="center" anchorY="middle">
        No floor plan available
      </Text>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
      <OrbitControls makeDefault />
    </>
  );
}

export default function FloorPlan3D({
  floorPlanUrl,
  walls,
  labels,
  analysing,
  placementMode,
  pendingWalls,
  onWallsPlaced,
}: FloorPlan3DProps) {
  const hasWalls = walls && walls.length > 0;

  return (
    <CanvasErrorBoundary>
      <div className="relative w-full aspect-video rounded-lg overflow-hidden border bg-gradient-to-b from-slate-100 to-slate-200">
        {placementMode && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 rounded-full bg-green-600 px-4 py-1.5 text-xs font-medium text-white shadow-lg">
            {placementMode === "wall"
              ? "Click two points to place a wall"
              : "Click corner, then two arm endpoints"}
          </div>
        )}

        {analysing && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-100/80 backdrop-blur-sm">
            <div className="text-center space-y-2">
              <div className="h-6 w-6 mx-auto animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="text-sm text-muted-foreground">Analysing floor plan...</p>
            </div>
          </div>
        )}

        <Canvas
          shadows
          camera={{ position: [18, 16, 22], fov: 45 }}
          gl={{ antialias: true }}
        >
          <Suspense fallback={<SceneFallback />}>
            {hasWalls ? (
              <WallScene walls={walls} labels={labels || []} placementActive={!!placementMode} />
            ) : (
              <EmptyScene />
            )}

            {placementMode && onWallsPlaced && (
              <WallPlacer
                mode={placementMode}
                floor={0}
                pendingWalls={pendingWalls || []}
                existingWalls={walls || []}
                onPlace={onWallsPlaced}
              />
            )}
          </Suspense>
        </Canvas>

        {floorPlanUrl && (
          <div className="absolute bottom-2 right-2 rounded-md border bg-white/90 shadow-lg overflow-hidden max-w-[30%]">
            <img
              src={floorPlanUrl}
              alt="Floor plan reference"
              className="block w-full h-auto"
            />
          </div>
        )}
      </div>
    </CanvasErrorBoundary>
  );
}
