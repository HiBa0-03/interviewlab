"use client";

/**
 * AVATAR 3D TEMPORAIRE (React Three Fiber).
 *
 * Ce buste stylisé est dessiné en code avec des formes simples : ce n'est PAS le modèle VRM final.
 * Le composant n'a besoin que d'une information : l'état de l'avatar (IDLE, SPEAKING, LISTENING).
 * Lorsque le modèle VRM sera prêt, on remplacera le contenu de <Bust /> par le chargement du modèle,
 * sans changer le reste de l'application.
 */

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { AvatarState } from "@/types";

const STATE_COLOR: Record<AvatarState, string> = {
  IDLE: "#5f7ce6",
  SPEAKING: "#a78bfa",
  LISTENING: "#7aa2ff",
};

/** Générateur pseudo-aléatoire déterministe (même résultat à chaque rendu). */
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function Particles() {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const random = seededRandom(42);
    const array = new Float32Array(160 * 3);
    for (let i = 0; i < 160; i++) {
      array[i * 3] = (random() - 0.5) * 9;
      array[i * 3 + 1] = (random() - 0.5) * 5;
      array[i * 3 + 2] = -1.5 - random() * 3;
    }
    return array;
  }, []);

  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.02;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.035} color="#93a9f0" transparent opacity={0.65} sizeAttenuation />
    </points>
  );
}

function Bust({ state }: { state: AvatarState }) {
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Mesh>(null);
  const eyes = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const haloMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const targetColor = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const speaking = state === "SPEAKING";
    const listening = state === "LISTENING";

    // Respiration
    if (root.current) root.current.position.y = -0.1 + Math.sin(t * 1.2) * 0.03;

    // Mouvements de tête selon l'état
    if (head.current) {
      head.current.rotation.y = Math.sin(t * 0.6) * 0.12;
      head.current.rotation.x = speaking ? Math.sin(t * 4.5) * 0.025 : listening ? 0.06 : 0;
      head.current.rotation.z = listening ? Math.sin(t * 1.1) * 0.04 : 0;
    }

    // Bouche : s'ouvre et se ferme quand l'avatar parle (animation simple, non synchronisée avec le son)
    if (mouth.current) {
      const open = speaking ? 0.25 + Math.abs(Math.sin(t * 9) * Math.sin(t * 2.7)) * 0.9 : 0.12;
      mouth.current.scale.y = THREE.MathUtils.lerp(mouth.current.scale.y, open, 0.35);
    }

    // Clignement des yeux
    if (eyes.current) eyes.current.scale.y = t % 4.2 < 0.14 ? 0.1 : 1;

    // Halo lumineux : couleur et rythme selon l'état
    if (halo.current) halo.current.rotation.z += delta * (speaking ? 0.6 : 0.2);
    if (haloMaterial.current) {
      targetColor.set(STATE_COLOR[state]);
      haloMaterial.current.color.lerp(targetColor, 0.08);
      haloMaterial.current.opacity = 0.55 + Math.sin(t * (listening ? 3 : 1.5)) * 0.15;
    }
  });

  return (
    <group ref={root}>
      {/* Halo derrière la tête */}
      <mesh ref={halo} position={[0, 0.3, -0.8]}>
        <torusGeometry args={[1.55, 0.018, 16, 128]} />
        <meshBasicMaterial ref={haloMaterial} color="#5f7ce6" transparent opacity={0.6} />
      </mesh>
      <mesh position={[0, 0.3, -0.85]}>
        <torusGeometry args={[1.85, 0.008, 16, 128]} />
        <meshBasicMaterial color="#8b5cf6" transparent opacity={0.3} />
      </mesh>

      {/* Buste */}
      <mesh position={[0, -1.35, 0]} scale={[1.55, 0.85, 0.75]}>
        <sphereGeometry args={[1, 48, 32]} />
        <meshStandardMaterial color="#121d44" metalness={0.55} roughness={0.38} />
      </mesh>
      <mesh position={[0, -0.95, 0.72]}>
        <sphereGeometry args={[0.07, 24, 16]} />
        <meshStandardMaterial color="#a78bfa" emissive="#8b5cf6" emissiveIntensity={2.2} />
      </mesh>

      {/* Cou */}
      <mesh position={[0, -0.45, 0]}>
        <cylinderGeometry args={[0.2, 0.24, 0.45, 24]} />
        <meshStandardMaterial color="#1b2b66" metalness={0.5} roughness={0.4} />
      </mesh>

      {/* Tête */}
      <group ref={head} position={[0, 0.2, 0]}>
        <mesh scale={[0.9, 1.05, 0.95]}>
          <sphereGeometry args={[0.62, 48, 32]} />
          <meshStandardMaterial color="#1b2b66" metalness={0.55} roughness={0.3} />
        </mesh>
        {/* Visière sombre */}
        <mesh position={[0, 0.0, 0.3]} scale={[0.82, 0.62, 0.6]}>
          <sphereGeometry args={[0.6, 48, 32]} />
          <meshStandardMaterial color="#070c22" metalness={0.8} roughness={0.15} emissive="#1b2b66" emissiveIntensity={0.25} />
        </mesh>
        {/* Yeux */}
        <group ref={eyes} position={[0, 0.07, 0.6]}>
          <mesh position={[-0.2, 0, 0]}>
            <sphereGeometry args={[0.065, 20, 16]} />
            <meshStandardMaterial color="#c4b5fd" emissive="#a78bfa" emissiveIntensity={2.5} />
          </mesh>
          <mesh position={[0.2, 0, 0]}>
            <sphereGeometry args={[0.065, 20, 16]} />
            <meshStandardMaterial color="#c4b5fd" emissive="#a78bfa" emissiveIntensity={2.5} />
          </mesh>
        </group>
        {/* Bouche */}
        <mesh ref={mouth} position={[0, -0.22, 0.6]} scale={[1, 0.12, 1]}>
          <boxGeometry args={[0.26, 0.1, 0.03]} />
          <meshStandardMaterial color="#7aa2ff" emissive="#5f7ce6" emissiveIntensity={1.8} />
        </mesh>
        {/* Oreillettes */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.58, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.09, 24]} />
            <meshStandardMaterial color="#8b5cf6" emissive="#7c3aed" emissiveIntensity={1.4} metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export default function AvatarCanvas({ state }: { state: AvatarState }) {
  return (
    <Canvas camera={{ position: [0, 0.15, 5], fov: 32 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 3, 4]} intensity={1.5} color="#c1cdf7" />
      <pointLight position={[-3, 1, 2]} intensity={30} color="#3452c4" />
      <pointLight position={[3, 0.5, 2]} intensity={35} color="#8b5cf6" />
      <Particles />
      <Bust state={state} />
    </Canvas>
  );
}
