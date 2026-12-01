"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const wheelPositions = [
  [-3.2, -1.55, -2.05],
  [2.8, -1.55, -2.05],
  [-3.2, -1.55, 2.05],
  [2.8, -1.55, 2.05],
];
const primaryRoute = [
  [-23, -2.2, 7],
  [-12, -2.2, 2],
  [-2, -2.2, 4],
  [8, -2.2, -1],
  [21, -2.2, -7],
];
const secondaryRoute = [
  [-19, -2.18, -8],
  [-8, -2.18, -4],
  [4, -2.18, -9],
  [17, -2.18, -3],
];

function Wheel({ position }) {
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.92, 0.92, 0.62, 24]} />
        <meshStandardMaterial color="#242422" roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.33, 0]}>
        <cylinderGeometry args={[0.43, 0.43, 0.07, 20]} />
        <meshStandardMaterial color="#d5d3cc" metalness={0.38} roughness={0.4} />
      </mesh>
    </group>
  );
}

function FleetVehicle({ scrollProgressRef }) {
  const vehicleRef = useRef(null);

  useFrame(({ clock }) => {
    const vehicle = vehicleRef.current;
    if (!vehicle) return;

    const progress = scrollProgressRef.current;
    vehicle.position.x = -1.2 + progress * 4.4;
    vehicle.position.y = Math.sin(clock.elapsedTime * 1.4) * 0.045;
    vehicle.rotation.y = -0.045 + progress * 0.08;
  });

  return (
    <group ref={vehicleRef}>
      <mesh position={[-0.55, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[8.6, 3.8, 3.8]} />
        <meshStandardMaterial color="#e2dfd7" roughness={0.52} />
      </mesh>
      <mesh position={[-0.55, 0.62, 1.92]} castShadow>
        <boxGeometry args={[8.3, 0.2, 0.08]} />
        <meshStandardMaterial color="#d9481e" roughness={0.42} />
      </mesh>
      <mesh position={[3.9, 0.55, 0]} castShadow>
        <boxGeometry args={[3.1, 3.5, 3.8]} />
        <meshStandardMaterial color="#282825" roughness={0.42} />
      </mesh>
      <mesh position={[4.23, 1.22, 0]} rotation={[0, 0, -0.12]}>
        <boxGeometry args={[0.12, 1.55, 2.85]} />
        <meshStandardMaterial color="#9daeb0" metalness={0.24} roughness={0.24} />
      </mesh>
      <mesh position={[5.51, 0.16, 0]}>
        <boxGeometry args={[0.12, 0.32, 2.9]} />
        <meshStandardMaterial color="#d9481e" emissive="#521408" />
      </mesh>
      <mesh position={[0.2, 1.12, 1.98]}>
        <boxGeometry args={[0.18, 0.42, 0.08]} />
        <meshStandardMaterial color="#d9481e" emissive="#521408" />
      </mesh>
      {wheelPositions.map((position, index) => (
        <Wheel key={index} position={position} />
      ))}
    </group>
  );
}

function RouteLine({ points, color, opacity = 0.72, radius = 0.045 }) {
  const curve = useMemo(
    () => new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
    [points],
  );

  return (
    <mesh>
      <tubeGeometry args={[curve, 80, radius, 6, false]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} />
    </mesh>
  );
}

function RouteBeacon({ position, phase = 0 }) {
  const beaconRef = useRef(null);

  useFrame(({ clock }) => {
    if (!beaconRef.current) return;
    const pulse = 0.85 + Math.sin(clock.elapsedTime * 2.1 + phase) * 0.15;
    beaconRef.current.scale.setScalar(pulse);
  });

  return (
    <mesh ref={beaconRef} position={position}>
      <sphereGeometry args={[0.22, 12, 12]} />
      <meshBasicMaterial color="#d9481e" />
    </mesh>
  );
}

function TelemetryGrid() {
  const gridRef = useRef(null);
  const count = 19 * 13;

  useEffect(() => {
    if (!gridRef.current) return;
    const point = new THREE.Object3D();

    for (let x = 0; x < 19; x += 1) {
      for (let z = 0; z < 13; z += 1) {
        point.position.set(x * 2.7 - 24.3, -2.45, z * 2.45 - 14.7);
        point.updateMatrix();
        gridRef.current.setMatrixAt(x * 13 + z, point.matrix);
      }
    }

    gridRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={gridRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[0.035, 5, 5]} />
      <meshBasicMaterial color="#bdbab1" />
    </instancedMesh>
  );
}

function CameraRig({ scrollProgressRef }) {
  useFrame(({ camera }) => {
    const progress = scrollProgressRef.current;
    camera.position.x += (progress * 2.7 - camera.position.x) * 0.035;
    camera.position.y += (9.5 - progress * 1.3 - camera.position.y) * 0.035;
    camera.position.z += (27 - progress * 3.5 - camera.position.z) * 0.035;
    camera.lookAt(progress * 1.1, -0.15, 0);
  });

  return null;
}

export default function HomeHeroScene({ scrollProgressRef, active, reducedMotion }) {
  return (
    <Canvas
      className="new-three-canvas"
      camera={{ position: [0, 9.5, 27], fov: 36, near: 0.1, far: 120 }}
      dpr={[1, 1.5]}
      frameloop={active && !reducedMotion ? "always" : "demand"}
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
      aria-hidden="true"
    >
      <ambientLight intensity={1.6} />
      <directionalLight position={[7, 14, 8]} intensity={3.1} />
      <pointLight position={[-9, 3, -8]} color="#e7b49f" intensity={30} distance={36} />
      <CameraRig scrollProgressRef={scrollProgressRef} />
      <TelemetryGrid />
      <RouteLine points={primaryRoute} color="#d9481e" />
      <RouteLine points={secondaryRoute} color="#9c9991" opacity={0.5} radius={0.025} />
      <RouteBeacon position={[-11, -1.95, 2.5]} phase={0.4} />
      <RouteBeacon position={[11, -1.95, -2.2]} phase={1.8} />
      <FleetVehicle scrollProgressRef={scrollProgressRef} />
    </Canvas>
  );
}
