export default function ShadowLight({ position }: { position: [number, number, number] }) {
  return (
    <directionalLight
      position={position}
      intensity={1}
      castShadow
      shadow-mapSize-width={1024}
      shadow-mapSize-height={1024}
      shadow-camera-left={-30}
      shadow-camera-right={30}
      shadow-camera-top={30}
      shadow-camera-bottom={-30}
      shadow-camera-near={0.5}
      shadow-camera-far={60}
    />
  );
}
