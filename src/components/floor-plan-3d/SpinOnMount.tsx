import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

const ANIMATION_DURATION = 2;
const CAMERA_RADIUS = 22;
const CAMERA_HEIGHT_BASE = 14;
const CAMERA_HEIGHT_OFFSET = 4;

export default function SpinOnMount({ centerX, centerZ }: { centerX: number; centerZ: number }) {
  const started = useRef(Date.now());

  useFrame(({ camera }) => {
    const elapsed = (Date.now() - started.current) / 1000;
    if (elapsed >= ANIMATION_DURATION) return;

    const t = elapsed / ANIMATION_DURATION;
    const angle = -Math.PI / 4 + t * Math.PI * 0.15;

    camera.position.set(
      centerX + Math.sin(angle) * CAMERA_RADIUS,
      CAMERA_HEIGHT_BASE + (1 - t) * CAMERA_HEIGHT_OFFSET,
      centerZ + Math.cos(angle) * CAMERA_RADIUS,
    );
    camera.lookAt(centerX, 0, centerZ);
  });

  return null;
}
