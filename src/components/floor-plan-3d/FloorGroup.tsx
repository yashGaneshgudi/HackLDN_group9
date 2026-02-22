import { Text } from "@react-three/drei";
import { WALL_HEIGHT } from "./constants";
import ExtrudedWall from "./ExtrudedWall";
import RoomLabel from "./RoomLabel";
import FloorPlane from "./FloorPlane";
import type { WallLine, RoomLabel as RoomLabelType } from "@/services/api";

interface FloorGroupProps {
  walls: WallLine[];
  labels: RoomLabelType[];
  title: string;
  /** Center X in 3D units for the title label */
  titleCenterX: number;
  position?: [number, number, number];
}

export default function FloorGroup({ walls, labels, title, titleCenterX, position }: FloorGroupProps) {
  if (walls.length === 0) return null;

  return (
    <group position={position}>
      <FloorPlane walls={walls} />
      <Text
        position={[titleCenterX, WALL_HEIGHT + 0.6, -0.8]}
        fontSize={0.35}
        color="#64748b"
        anchorX="center"
        anchorY="middle"
        rotation={[-Math.PI / 2, 0, 0]}
      >
        {title}
      </Text>
      {walls.map((wall, i) => (
        <ExtrudedWall key={i} wall={wall} />
      ))}
      {labels.map((label, i) => (
        <RoomLabel key={i} label={label} />
      ))}
    </group>
  );
}
