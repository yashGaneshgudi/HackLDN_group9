import { useMemo } from "react";
import { Text } from "@react-three/drei";
import * as THREE from "three";
import { FLOOR_Y, WALL_HEIGHT, M_TO_3D } from "./constants";
import { labelColor } from "./utils";
import type { RoomLabel as RoomLabelType } from "@/services/api";

export default function RoomLabel({ label }: { label: RoomLabelType }) {
  const color = useMemo(() => new THREE.Color(labelColor(label.label)), [label.label]);

  const x = label.cx * M_TO_3D;
  const z = label.cy * M_TO_3D;

  return (
    <group>
      <mesh position={[x, FLOOR_Y + 0.005, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.6, 32]} />
        <meshStandardMaterial color={color} transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>
      <Text
        position={[x, WALL_HEIGHT + 0.3, z]}
        fontSize={0.35}
        color="#1e293b"
        anchorX="center"
        anchorY="middle"
        rotation={[-Math.PI / 2, 0, 0]}
      >
        {label.label}
      </Text>
    </group>
  );
}
