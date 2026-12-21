"use client";

/**
 * AVATAR 3D DU RECRUTEUR (React Three Fiber + GLB MetaPerson).
 *
 * Modèle humain fourni par l'utilisateur (MetaPerson, export .glb : public/avatars/metaperson.glb), chargé
 * avec le GLTFLoader de three.js. Le composant n'a toujours besoin que d'une information : l'état de l'avatar
 * (IDLE, SPEAKING, LISTENING). Le modèle contient un squelette et les « blendshapes » ARKit du visage, ce qui
 * permet :
 * - les lèvres synchronisées avec la lecture vocale (visèmes de lib/speech/lipSync.ts convertis en jawOpen,
 *   mouthFunnel, mouthPucker, mouthStretch…) ;
 * - le clignement des yeux (eyeBlinkLeft/Right), le regard (os LeftEye/RightEye) ;
 * - les mouvements de tête et la respiration (os Head, Neck, Spine) ;
 * - les expressions (sourire, sourcils).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { sampleVisemes, type VisemeWeights } from "@/lib/speech/lipSync";
import type { AvatarState } from "@/types";

export const AVATAR_MODEL_URL = "/avatars/metaperson.glb";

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

/** Particules lumineuses discrètes en arrière-plan (identité visuelle de l'application). */
function Particles({ center }: { center: THREE.Vector3 }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const random = seededRandom(42);
    const array = new Float32Array(120 * 3);
    for (let i = 0; i < 120; i++) {
      array[i * 3] = center.x + (random() - 0.5) * 3;
      array[i * 3 + 1] = center.y + (random() - 0.5) * 1.8;
      array[i * 3 + 2] = center.z - 0.6 - random() * 1.5;
    }
    return array;
  }, [center]);

  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.01;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.012} color="#93a9f0" transparent opacity={0.5} sizeAttenuation />
    </points>
  );
}

type LoadStatus = { kind: "loading"; progress: number } | { kind: "ready"; model: THREE.Object3D } | { kind: "error" };

/**
 * Chargement unique du modèle : il est gardé en mémoire et réutilisé quand l'avatar change d'écran
 * (préparation -> entretien), au lieu de retélécharger 17 Mo à chaque fois.
 */
let cachedModel: Promise<THREE.Object3D> | null = null;

function loadModel(url: string, onProgress: (ratio: number) => void): Promise<THREE.Object3D> {
  if (!cachedModel) {
    cachedModel = new GLTFLoader()
      .loadAsync(url, (event) => {
        if (event.total > 0) onProgress(event.loaded / event.total);
      })
      .then((gltf) => {
        gltf.scene.traverse((obj) => {
          // Les maillages animés par squelette ont des boîtes englobantes fausses : pas de « culling ».
          obj.frustumCulled = false;
        });
        prepareHair(gltf.scene);
        return gltf.scene;
      })
      .catch((error: unknown) => {
        cachedModel = null; // une nouvelle tentative restera possible
        throw error;
      });
  }
  return cachedModel;
}

/**
 * Les cheveux MetaPerson sont des « cartes » transparentes à une seule face : rendues telles quelles, elles
 * laissent des trous et des traînées claires. Rendu en deux passes : une passe opaque (mèches pleines, deux
 * faces) puis une passe transparente qui adoucit les pointes.
 */
function prepareHair(root: THREE.Object3D) {
  const hair = root.getObjectByName("haircut");
  if (!(hair instanceof THREE.SkinnedMesh) || !(hair.material instanceof THREE.MeshStandardMaterial)) return;
  const solid = hair.material;
  solid.side = THREE.DoubleSide;
  solid.transparent = false;
  solid.alphaTest = 0.5;
  const softMaterial = solid.clone();
  softMaterial.transparent = true;
  softMaterial.alphaTest = 0;
  softMaterial.depthWrite = false;
  const soft = new THREE.SkinnedMesh(hair.geometry, softMaterial);
  soft.name = "haircut-soft";
  soft.bind(hair.skeleton, hair.bindMatrix);
  soft.renderOrder = 1;
  soft.frustumCulled = false;
  hair.parent?.add(soft);
}

function useModel(url: string): LoadStatus {
  const [status, setStatus] = useState<LoadStatus>({ kind: "loading", progress: 0 });

  useEffect(() => {
    let active = true;
    loadModel(url, (progress) => active && setStatus({ kind: "loading", progress }))
      .then((model) => active && setStatus({ kind: "ready", model }))
      .catch(() => active && setStatus({ kind: "error" }));
    return () => {
      active = false;
    };
  }, [url]);

  return status;
}

/** Accès aux blendshapes du visage, répartis sur plusieurs maillages (tête, cils, dents). */
class FaceRig {
  private targets = new Map<string, { influences: number[]; index: number }[]>();

  constructor(root: THREE.Object3D) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
        const list = this.targets.get(name) ?? [];
        list.push({ influences: mesh.morphTargetInfluences, index });
        this.targets.set(name, list);
      }
    });
  }

  has(name: string) {
    return this.targets.has(name);
  }

  set(name: string, value: number) {
    const list = this.targets.get(name);
    if (!list) return;
    const v = THREE.MathUtils.clamp(value, 0, 1);
    for (const target of list) target.influences[target.index] = v;
  }
}

/** Os animés, avec leur orientation de repos (les mouvements s'ajoutent à cette orientation). */
type Joint = { bone: THREE.Object3D; rest: THREE.Quaternion };

function joint(root: THREE.Object3D, name: string): Joint | null {
  const bone = root.getObjectByName(name);
  return bone ? { bone, rest: bone.quaternion.clone() } : null;
}

const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();

function pose(j: Joint | null, x: number, y: number, z: number) {
  if (!j) return;
  tmpQuat.setFromEuler(tmpEuler.set(x, y, z));
  j.bone.quaternion.copy(j.rest).multiply(tmpQuat);
}

/**
 * Pose naturelle : le modèle est exporté bras écartés (pose en T). Chaque bras est tourné, dans l'espace
 * du monde, pour pointer vers le bas, légèrement écarté du corps et vers l'avant.
 */
function lowerArm(root: THREE.Object3D, armName: string, childName: string, side: 1 | -1) {
  const arm = root.getObjectByName(armName);
  const child = root.getObjectByName(childName);
  if (!arm || !child || !arm.parent) return;
  root.updateMatrixWorld(true);
  const armPos = arm.getWorldPosition(new THREE.Vector3());
  const childPos = child.getWorldPosition(new THREE.Vector3());
  const current = childPos.sub(armPos).normalize();
  const wanted = new THREE.Vector3(side * 0.16, -1, 0.06).normalize();
  const delta = new THREE.Quaternion().setFromUnitVectors(current, wanted);
  const world = arm.getWorldQuaternion(new THREE.Quaternion());
  const parentWorld = arm.parent.getWorldQuaternion(new THREE.Quaternion());
  arm.quaternion.copy(parentWorld.invert().multiply(delta.multiply(world)));
}

function applyRestPose(root: THREE.Object3D) {
  if (root.userData.restPoseApplied) return; // modèle mis en cache : pose appliquée une seule fois
  lowerArm(root, "LeftArm", "LeftForeArm", 1);
  lowerArm(root, "RightArm", "RightForeArm", -1);
  // Avant-bras très légèrement fléchis, pour une posture moins raide.
  for (const name of ["LeftForeArm", "RightForeArm"]) {
    const forearm = root.getObjectByName(name);
    forearm?.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0, 0)));
  }
  root.userData.restPoseApplied = true;
  root.updateMatrixWorld(true);
}

/** Correspondance visème -> blendshapes ARKit (valeurs pour un visème à 100 %). */
const VISEME_SHAPES: Record<keyof VisemeWeights, Record<string, number>> = {
  aa: { jawOpen: 0.5, mouthLowerDownLeft: 0.28, mouthLowerDownRight: 0.28, mouthUpperUpLeft: 0.1, mouthUpperUpRight: 0.1 },
  ih: { jawOpen: 0.2, mouthStretchLeft: 0.25, mouthStretchRight: 0.25, mouthLowerDownLeft: 0.15, mouthLowerDownRight: 0.15 },
  ee: { jawOpen: 0.16, mouthStretchLeft: 0.38, mouthStretchRight: 0.38, mouthSmileLeft: 0.15, mouthSmileRight: 0.15 },
  oh: { jawOpen: 0.36, mouthFunnel: 0.5, mouthPucker: 0.18 },
  ou: { jawOpen: 0.14, mouthPucker: 0.65, mouthFunnel: 0.32 },
};
const MOUTH_SHAPES = [...new Set(Object.values(VISEME_SHAPES).flatMap((shape) => Object.keys(shape)))];
const VISEMES = Object.keys(VISEME_SHAPES) as (keyof VisemeWeights)[];

/** Animation du visage et du haut du corps, image par image. */
function Recruiter({ model, state }: { model: THREE.Object3D; state: AvatarState }) {
  const rig = useMemo(() => {
    applyRestPose(model);
    return {
      face: new FaceRig(model),
      spine: joint(model, "Spine1"),
      chest: joint(model, "Spine2"),
      neck: joint(model, "Neck"),
      head: joint(model, "Head"),
      leftEye: joint(model, "LeftEye"),
      rightEye: joint(model, "RightEye"),
    };
  }, [model]);
  const visemes = useRef<VisemeWeights>({ aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 });
  const mouth = useRef<Record<string, number>>({});
  const blink = useRef({ next: 2, start: -1 });
  const gaze = useRef({ next: 1.5, x: 0, y: 0, cx: 0, cy: 0 });
  const headPose = useRef({ x: 0, y: 0, z: 0 });
  const mood = useRef({ smile: 0, brow: 0 });

  useEffect(() => {
    // Développement uniquement : accès au modèle depuis la console pour vérifier les animations.
    if (process.env.NODE_ENV === "development") (window as unknown as { __avatarModel?: THREE.Object3D }).__avatarModel = model;
  }, [model]);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const dt = Math.min(delta, 0.1);
    const speaking = state === "SPEAKING";
    const listening = state === "LISTENING";
    const { face } = rig;

    // --- Respiration et posture
    const breath = Math.sin(t * 1.3);
    pose(rig.chest, breath * 0.01, 0, 0);
    pose(rig.spine, 0, Math.sin(t * 0.35) * 0.015, 0);

    // --- Tête : légers mouvements continus, hochements discrets en parole, inclinaison attentive en écoute
    const nod = speaking ? Math.sin(t * 2.6) * 0.025 + Math.sin(t * 5.3) * 0.01 : 0;
    const h = headPose.current;
    h.x = THREE.MathUtils.damp(h.x, (listening ? 0.04 : 0) + nod + Math.sin(t * 0.7) * 0.012, 6, dt);
    h.y = THREE.MathUtils.damp(h.y, Math.sin(t * 0.45) * 0.05 + Math.sin(t * 1.1) * 0.012, 4, dt);
    h.z = THREE.MathUtils.damp(h.z, listening ? 0.05 + Math.sin(t * 0.8) * 0.012 : Math.sin(t * 0.55) * 0.015, 4, dt);
    pose(rig.head, h.x, h.y, h.z);
    pose(rig.neck, 0, Math.sin(t * 0.3) * 0.025, 0);

    // --- Regard : vers le candidat (la caméra), avec une petite saccade toutes les 1,5 à 4 s.
    // La tête tourne légèrement : les yeux compensent pour rester sur le candidat.
    const g = gaze.current;
    if (t > g.next) {
      const r = Math.random();
      g.x = r < 0.6 ? 0 : (Math.random() - 0.5) * 0.12;
      g.y = r < 0.6 ? 0 : (Math.random() - 0.5) * 0.06;
      g.next = t + 1.5 + Math.random() * 2.5;
    }
    g.cx = THREE.MathUtils.damp(g.cx, g.x - h.y * 0.8, 25, dt);
    g.cy = THREE.MathUtils.damp(g.cy, g.y - h.x * 0.8, 25, dt);
    pose(rig.leftEye, g.cy, g.cx, 0);
    pose(rig.rightEye, g.cy, g.cx, 0);
    // Paupières qui accompagnent le regard vers le bas / le haut.
    face.set("eyeLookDownLeft", Math.max(0, g.cy) * 3);
    face.set("eyeLookDownRight", Math.max(0, g.cy) * 3);
    face.set("eyeLookUpLeft", Math.max(0, -g.cy) * 3);
    face.set("eyeLookUpRight", Math.max(0, -g.cy) * 3);

    // --- Clignements irréguliers (parfois doubles)
    const b = blink.current;
    if (b.start < 0 && t > b.next) b.start = t;
    let blinkValue = 0;
    if (b.start >= 0) {
      const p = (t - b.start) / 0.16;
      if (p >= 1) {
        b.start = -1;
        b.next = t + (Math.random() < 0.15 ? 0.25 : 2.2 + Math.random() * 3.8);
      } else {
        blinkValue = Math.sin(Math.PI * p);
      }
    }
    face.set("eyeBlinkLeft", blinkValue);
    face.set("eyeBlinkRight", blinkValue);

    // --- Expressions : sourire bienveillant en écoute, sourcils expressifs en parole
    const m = mood.current;
    m.smile = THREE.MathUtils.damp(m.smile, listening ? 0.28 : speaking ? 0.1 : 0.16, 3, dt);
    const browTarget = speaking ? Math.max(0, Math.sin(t * 1.7)) * 0.22 : listening ? 0.12 : 0.04;
    m.brow = THREE.MathUtils.damp(m.brow, browTarget, 4, dt);
    face.set("browInnerUp", m.brow);
    face.set("browOuterUpLeft", m.brow * 0.5);
    face.set("browOuterUpRight", m.brow * 0.5);
    face.set("cheekSquintLeft", m.smile * 0.25);
    face.set("cheekSquintRight", m.smile * 0.25);

    // --- Lèvres : visèmes calculés à partir de la lecture vocale en cours
    const target = speaking ? sampleVisemes(visemes.current) : null;
    const goals: Record<string, number> = { mouthSmileLeft: m.smile, mouthSmileRight: m.smile };
    for (const name of MOUTH_SHAPES) goals[name] ??= 0;
    if (target) {
      for (const v of VISEMES) {
        for (const [name, weight] of Object.entries(VISEME_SHAPES[v])) goals[name] += weight * target[v];
      }
    }
    for (const [name, goal] of Object.entries(goals)) {
      const value = THREE.MathUtils.damp(mouth.current[name] ?? 0, goal, 18, dt);
      mouth.current[name] = value;
      face.set(name, value);
    }
  });

  return <primitive object={model} />;
}

/** La scène three.js est un objet mutable par nature : modification isolée dans une fonction. */
function setSceneEnvironment(scene: THREE.Scene, texture: THREE.Texture | null, intensity = 1) {
  scene.environment = texture;
  scene.environmentIntensity = intensity;
}

/** Éclairage d'ambiance réaliste (reflets de la peau, des yeux et des cheveux), sans fichier externe. */
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    setSceneEnvironment(scene, texture, 0.45);
    return () => {
      setSceneEnvironment(scene, null);
      texture.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Cadre la caméra en plan poitrine sur le visage, quelle que soit la taille du modèle. */
function BustCamera({ model, onFramed }: { model: THREE.Object3D; onFramed: (center: THREE.Vector3) => void }) {
  const { camera, size } = useThree();
  useEffect(() => {
    model.updateMatrixWorld(true);
    const head = model.getObjectByName("Head");
    const target = new THREE.Vector3(0, 1.4, 0);
    head?.getWorldPosition(target);
    // Cadrage adapté au format : dans un cadre large et bas, la carte de la question recouvre le bas de
    // l'image (SimulationRoom) ; le visage est donc placé dans le haut du cadre pour rester visible.
    const aspect = size.width / size.height;
    const distance = aspect < 1 ? 1.6 : aspect > 1.4 ? 1.3 : 1.25;
    const faceHeight = aspect > 1.4 ? 0.5 : aspect < 1 ? 0.25 : 0.35; // position verticale du visage (-1 bas, 1 haut)
    const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 30;
    const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const faceY = target.y + 0.05; // centre du visage (cheveux compris), au-dessus de l'articulation de la tête
    const lookY = faceY - faceHeight * halfHeight;
    camera.position.set(target.x, lookY + 0.02, target.z + distance);
    camera.lookAt(target.x, lookY, target.z);
    camera.updateProjectionMatrix();
    onFramed(target.clone());
  }, [model, camera, size.width, size.height, onFramed]);
  return null;
}

export default function AvatarCanvas({ state }: { state: AvatarState }) {
  const status = useModel(AVATAR_MODEL_URL);
  const [center, setCenter] = useState<THREE.Vector3 | null>(null);

  if (status.kind === "error") {
    // Remonté à AvatarErrorBoundary (AvatarStage), qui affiche un message à la place de l'avatar.
    throw new Error("Le modèle 3D de l'avatar n'a pas pu être chargé.");
  }

  return (
    <div className="relative size-full">
      <Canvas camera={{ position: [0, 1.4, 1.1], fov: 30, near: 0.05, far: 20 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <StudioEnvironment />
        <ambientLight intensity={0.35} />
        {/* Lumière principale chaude, contre-jour froid et liseré violet (identité visuelle) */}
        <directionalLight position={[0.7, 2.2, 1.8]} intensity={2.2} color="#fff2e6" />
        <directionalLight position={[-1.6, 1.4, 1]} intensity={0.6} color="#c7d3ff" />
        <pointLight position={[1.1, 1.8, -0.7]} intensity={3} color="#8b5cf6" />
        {status.kind === "ready" && (
          <>
            <BustCamera model={status.model} onFramed={setCenter} />
            <Recruiter model={status.model} state={state} />
            {center && <Particles center={center} />}
          </>
        )}
      </Canvas>
      {status.kind === "loading" && (
        <div className="absolute inset-0 grid place-items-center text-sm text-slate-300" role="status">
          <div className="text-center">
            <div className="mx-auto mb-3 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-night-400 to-violet-500 transition-all" style={{ width: `${Math.round(status.progress * 100)}%` }} />
            </div>
            Chargement du recruteur… {Math.round(status.progress * 100)} %
          </div>
        </div>
      )}
    </div>
  );
}
