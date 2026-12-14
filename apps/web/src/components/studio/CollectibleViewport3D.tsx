"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { Box, Pause, Play, RotateCcw } from "lucide-react";
import type { MaterialSpec, ModelGeometryType } from "@/types/store";

export interface StudioTransform {
  visualScale: number;
  plinthAnchorY: number;
  photoScaleMultiplier?: number;
  cameraPosition?: [number, number, number];
}

interface CollectibleViewport3DProps {
  modelType: ModelGeometryType;
  modelAssetUrl?: string | null;
  productName: string;
  material: MaterialSpec;
  studioTransform?: StudioTransform;
}

const DEFAULT_STUDIO_TRANSFORM: StudioTransform = {
  visualScale: 1,
  plinthAnchorY: 0,
};

function buildCollectibleGroup(
  modelType: ModelGeometryType,
  material: THREE.MeshPhysicalMaterial,
): THREE.Group {
  const root = new THREE.Group();

  const addMesh = (
    geometry: THREE.BufferGeometry,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // Shared collector plinth base
  addMesh(new THREE.CylinderGeometry(1.12, 1.24, 0.2, 48), [0, -1.22, 0]);
  addMesh(new THREE.CylinderGeometry(0.95, 1.08, 0.12, 48), [0, -1.06, 0]);

  if (modelType === "ganesha-idol") {
    // Lotus throne petals
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      addMesh(
        new THREE.ConeGeometry(0.22, 0.34, 4),
        [Math.cos(a) * 0.78, -0.88, Math.sin(a) * 0.78],
        [0.8, -a, 0],
      );
    }
    // Torso & seated legs
    addMesh(
      new THREE.SphereGeometry(0.56, 20, 16),
      [0, -0.45, 0],
      [0, 0, 0],
      [1.05, 0.92, 0.9],
    );
    addMesh(
      new THREE.TorusGeometry(0.46, 0.16, 12, 24, Math.PI * 1.4),
      [0, -0.76, 0.08],
      [Math.PI / 2, 0, -Math.PI * 0.2],
    );
    // Head & ears
    addMesh(new THREE.SphereGeometry(0.36, 20, 16), [0, 0.22, 0.04]);
    addMesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.08, 12),
      [-0.4, 0.22, -0.02],
      [0, 0, Math.PI / 2],
      [1, 1, 1.25],
    );
    addMesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.08, 12),
      [0.4, 0.22, -0.02],
      [0, 0, Math.PI / 2],
      [1, 1, 1.25],
    );
    // Curved trunk
    addMesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.42, 12),
      [0, 0.05, 0.34],
      [0.45, 0, 0],
    );
    addMesh(
      new THREE.SphereGeometry(0.1, 12, 12),
      [0.08, -0.14, 0.46],
    );
    // Tiered mukut crown
    addMesh(new THREE.ConeGeometry(0.26, 0.48, 8), [0, 0.72, 0.02]);
    // Halo prabhavali ring
    addMesh(
      new THREE.TorusGeometry(0.88, 0.055, 16, 48),
      [0, 0.12, -0.22],
      [0, 0, 0],
    );
  } else if (modelType === "shiva-bust") {
    // Broad shoulders & meditative torso
    addMesh(new THREE.CylinderGeometry(0.56, 0.78, 0.56, 8), [0, -0.72, 0]);
    // Neck & serene sculpted head
    addMesh(new THREE.CylinderGeometry(0.24, 0.28, 0.28, 12), [0, -0.32, 0]);
    addMesh(
      new THREE.DodecahedronGeometry(0.44, 1),
      [0, 0.08, 0.02],
      [0, 0, 0],
      [0.88, 1.12, 0.96],
    );
    // Jata topknot & crescent moon
    addMesh(new THREE.SphereGeometry(0.22, 16, 12), [0, 0.62, -0.04]);
    addMesh(
      new THREE.TorusGeometry(0.14, 0.035, 10, 24, Math.PI * 1.25),
      [0.14, 0.64, 0.14],
      [0.2, 0.3, -0.6],
    );
    // Rudraksha / necklace collar
    addMesh(
      new THREE.TorusGeometry(0.46, 0.05, 10, 24),
      [0, -0.44, 0.06],
      [Math.PI / 2 + 0.18, 0, 0],
    );
  } else if (modelType === "buddha-statue") {
    // Meditative seated base & folded legs
    addMesh(
      new THREE.CylinderGeometry(0.68, 0.76, 0.24, 24),
      [0, -0.84, 0],
    );
    addMesh(
      new THREE.TorusGeometry(0.48, 0.15, 12, 24),
      [0, -0.64, 0.04],
      [Math.PI / 2, 0, 0],
    );
    // Calm torso & shoulders
    addMesh(new THREE.CylinderGeometry(0.32, 0.44, 0.68, 16), [0, -0.2, 0]);
    // Head & ushnisha
    addMesh(new THREE.SphereGeometry(0.28, 20, 16), [0, 0.34, 0.02]);
    addMesh(new THREE.SphereGeometry(0.12, 16, 12), [0, 0.64, 0]);
    // Back halo disc
    addMesh(
      new THREE.TorusGeometry(0.68, 0.04, 14, 48),
      [0, 0.25, -0.22],
    );
  } else if (modelType === "anime-ronin") {
    // Armored shoulders
    addMesh(new THREE.CylinderGeometry(0.5, 0.68, 0.44, 6), [0, -0.76, 0]);
    addMesh(
      new THREE.BoxGeometry(0.42, 0.2, 0.54),
      [-0.58, -0.58, 0],
      [0, 0, 0.35],
    );
    addMesh(
      new THREE.BoxGeometry(0.42, 0.2, 0.54),
      [0.58, -0.58, 0],
      [0, 0, -0.35],
    );
    // Menpo masked head
    addMesh(
      new THREE.DodecahedronGeometry(0.46, 0),
      [0, -0.06, 0.04],
      [0.08, Math.PI / 8, 0],
      [0.9, 1.08, 1.0],
    );
    // Kabuto helmet dome & flared shikoro
    addMesh(
      new THREE.SphereGeometry(0.54, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      [0, 0.14, -0.02],
    );
    // Twin sweeping oni horns
    addMesh(
      new THREE.ConeGeometry(0.1, 0.72, 4),
      [-0.32, 0.68, 0.32],
      [0.35, 0, 0.42],
    );
    addMesh(
      new THREE.ConeGeometry(0.1, 0.72, 4),
      [0.32, 0.68, 0.32],
      [0.35, 0, -0.42],
    );
  } else if (modelType === "cinema-cowl") {
    // Collar & armored chest
    addMesh(new THREE.CylinderGeometry(0.46, 0.7, 0.5, 8), [0, -0.74, 0]);
    // Sculpted cowl cranium & jaw
    addMesh(
      new THREE.BoxGeometry(0.7, 0.82, 0.78),
      [0, 0.04, 0.02],
      [0.06, 0, 0],
    );
    // Brow ridge
    addMesh(
      new THREE.BoxGeometry(0.76, 0.16, 0.32),
      [0, 0.24, 0.36],
      [0.2, 0, 0],
    );
    // Iconic pointed cowl ears
    addMesh(
      new THREE.ConeGeometry(0.12, 0.66, 4),
      [-0.28, 0.72, -0.06],
      [-0.1, Math.PI / 4, 0.06],
    );
    addMesh(
      new THREE.ConeGeometry(0.12, 0.66, 4),
      [0.28, 0.72, -0.06],
      [-0.1, Math.PI / 4, -0.06],
    );
  } else if (modelType === "mecha-head") {
    // Neck & armored collar
    addMesh(new THREE.CylinderGeometry(0.38, 0.54, 0.42, 6), [0, -0.76, 0]);
    // Angular mecha head & snout
    addMesh(
      new THREE.BoxGeometry(0.64, 0.68, 0.92),
      [0, 0.02, 0.08],
      [0.12, 0, 0],
    );
    // Swept side fins
    addMesh(
      new THREE.BoxGeometry(0.12, 0.84, 0.44),
      [-0.4, 0.34, -0.18],
      [-0.38, 0, 0.12],
    );
    addMesh(
      new THREE.BoxGeometry(0.12, 0.84, 0.44),
      [0.4, 0.34, -0.18],
      [-0.38, 0, -0.12],
    );
    // Central horn crest
    addMesh(
      new THREE.ConeGeometry(0.1, 0.76, 4),
      [0, 0.62, 0.32],
      [0.32, Math.PI / 4, 0],
    );
  } else if (modelType === "lotus-decor") {
    // Central bud
    addMesh(new THREE.SphereGeometry(0.28, 16, 16), [0, -0.42, 0]);
    addMesh(new THREE.ConeGeometry(0.24, 0.54, 8), [0, -0.12, 0]);
    // Inner ring of 6 petals
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      addMesh(
        new THREE.ConeGeometry(0.24, 0.78, 4),
        [Math.cos(a) * 0.44, -0.34, Math.sin(a) * 0.44],
        [0, -a, -0.58],
      );
    }
    // Outer ring of 8 petals
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
      addMesh(
        new THREE.ConeGeometry(0.26, 0.92, 4),
        [Math.cos(a) * 0.76, -0.56, Math.sin(a) * 0.76],
        [0, -a, -0.95],
      );
    }
  } else {
    // Jali Architectural Lantern / Monolith
    addMesh(new THREE.CylinderGeometry(0.58, 0.76, 0.22, 6), [0, -0.88, 0]);
    addMesh(new THREE.CylinderGeometry(0.32, 0.36, 1.12, 6), [0, 0.12, 0]);
    addMesh(new THREE.ConeGeometry(0.32, 0.58, 6), [0, 0.97, 0]);
    addMesh(
      new THREE.ConeGeometry(0.36, 0.46, 6),
      [0, -0.67, 0],
      [Math.PI, 0, 0],
    );
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const r = 0.68;
      addMesh(
        new THREE.BoxGeometry(0.11, 1.48, 0.11),
        [Math.cos(angle) * r, -0.1, Math.sin(angle) * r],
        [0, -angle, 0],
      );
    }
    addMesh(
      new THREE.TorusGeometry(0.68, 0.045, 16, 48),
      [0, 0.46, 0],
      [Math.PI / 2, 0, 0],
    );
  }

  return root;
}

export function CollectibleViewport3D({
  modelType,
  modelAssetUrl,
  productName,
  material,
  studioTransform = DEFAULT_STUDIO_TRANSFORM,
}: CollectibleViewport3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const materialRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const transformRef = useRef<StudioTransform>(studioTransform);

  const [autoRotate, setAutoRotate] = useState(true);
  const [wireframe, setWireframe] = useState(false);

  // Initialize WebGL scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(2.8, 1.7, 3.4);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "default",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTexture = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    scene.environment = envTexture;

    // Studio three-point lighting
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(4, 6, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc7d2fe, 0.9);
    fillLight.position.set(-4, 2, -2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfde68a, 1.1);
    rimLight.position.set(0, 4, -5);
    scene.add(rimLight);

    // Subtle shadow catcher floor
    const shadowPlane = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 48),
      new THREE.ShadowMaterial({ opacity: 0.28 }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.325;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const pbrMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(material.pbr.color),
      metalness: material.pbr.metalness,
      roughness: material.pbr.roughness,
      clearcoat: material.pbr.clearcoat,
      clearcoatRoughness: material.pbr.clearcoatRoughness,
      envMapIntensity: material.pbr.envMapIntensity,
    });
    materialRef.current = pbrMat;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.2;
    controls.maxDistance = 6.5;
    controls.target.set(0, -0.05, 0);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.4;
    controlsRef.current = controls;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (document.hidden) return;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      if (modelGroupRef.current) {
        modelGroupRef.current.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
          }
        });
        modelGroupRef.current = null;
      }
      shadowPlane.geometry.dispose();
      (shadowPlane.material as THREE.Material).dispose();
      keyLight.shadow.map?.dispose();
      controls.dispose();
      envTexture.dispose();
      pmremGenerator.dispose();
      pbrMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild geometry or load .glb asset when selected collectible changes
  useEffect(() => {
    const scene = sceneRef.current;
    const pbrMat = materialRef.current;
    if (!scene || !pbrMat) return;

    let cancelled = false;

    const replaceModelGroup = (nextGroup: THREE.Group) => {
      if (modelGroupRef.current) {
        scene.remove(modelGroupRef.current);
        modelGroupRef.current.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
          }
        });
      }
      const { visualScale, plinthAnchorY } = transformRef.current;
      nextGroup.scale.setScalar(visualScale);
      nextGroup.position.y = plinthAnchorY;
      modelGroupRef.current = nextGroup;
      scene.add(nextGroup);
    };

    if (modelAssetUrl) {
      const isStl =
        modelAssetUrl.toLowerCase().endsWith(".stl") ||
        modelAssetUrl.toLowerCase().endsWith("/cad");

      if (isStl) {
        const stlLoader = new STLLoader();
        stlLoader.load(
          modelAssetUrl,
          (geometry) => {
            if (cancelled) {
              geometry.dispose();
              return;
            }
            geometry.computeVertexNormals();
            geometry.computeBoundingBox();
            const box = geometry.boundingBox ?? new THREE.Box3();
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z) || 1;
            const scale = 1.9 / maxDim;

            const mesh = new THREE.Mesh(geometry, pbrMat);
            mesh.scale.setScalar(scale);
            // Many CAD STLs are Z-up; stand upright if Z is tallest
            if (size.z > size.y * 1.15) {
              mesh.rotation.x = -Math.PI / 2;
            }
            mesh.updateMatrixWorld(true);

            const positionedBox = new THREE.Box3().setFromObject(mesh);
            const center = positionedBox.getCenter(new THREE.Vector3());
            mesh.position.x -= center.x;
            mesh.position.z -= center.z;
            mesh.position.y -= positionedBox.min.y + 0.98;
            mesh.castShadow = true;
            mesh.receiveShadow = true;

            const wrapper = new THREE.Group();
            const plinth = new THREE.Mesh(
              new THREE.CylinderGeometry(1.12, 1.24, 0.2, 48),
              pbrMat,
            );
            plinth.position.set(0, -1.1, 0);
            plinth.castShadow = true;
            plinth.receiveShadow = true;
            wrapper.add(plinth);
            wrapper.add(mesh);

            replaceModelGroup(wrapper);
          },
          undefined,
          () => {
            if (cancelled) return;
            replaceModelGroup(buildCollectibleGroup(modelType, pbrMat));
          },
        );
      } else {
        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath("https://www.gstatic.com/draco/v1/decoders/");
        const gltfLoader = new GLTFLoader();
        gltfLoader.setDRACOLoader(dracoLoader);

        gltfLoader.load(
          modelAssetUrl,
          (gltf) => {
            if (cancelled) return;
            const loaded = gltf.scene;
            const box = new THREE.Box3().setFromObject(loaded);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z) || 1;
            const scale = 1.9 / maxDim;
            loaded.scale.setScalar(scale);

            const centeredBox = new THREE.Box3().setFromObject(loaded);
            const center = centeredBox.getCenter(new THREE.Vector3());
            loaded.position.sub(center);
            loaded.position.y += 0.05;

            loaded.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.material = pbrMat;
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });

            const wrapper = new THREE.Group();
            const plinth = new THREE.Mesh(
              new THREE.CylinderGeometry(1.12, 1.24, 0.2, 48),
              pbrMat,
            );
            plinth.position.set(0, -1.22, 0);
            plinth.castShadow = true;
            plinth.receiveShadow = true;
            wrapper.add(plinth);
            wrapper.add(loaded);

            replaceModelGroup(wrapper);
            dracoLoader.dispose();
          },
          undefined,
          () => {
            if (cancelled) return;
            dracoLoader.dispose();
            replaceModelGroup(buildCollectibleGroup(modelType, pbrMat));
          },
        );
      }
    } else {
      replaceModelGroup(buildCollectibleGroup(modelType, pbrMat));
    }

    return () => {
      cancelled = true;
    };
  }, [modelType, modelAssetUrl]);

  // Update PBR properties immediately when material changes
  useEffect(() => {
    const pbrMat = materialRef.current;
    if (!pbrMat) return;
    pbrMat.color.set(material.pbr.color);
    pbrMat.metalness = material.pbr.metalness;
    pbrMat.roughness = material.pbr.roughness;
    pbrMat.clearcoat = material.pbr.clearcoat;
    pbrMat.clearcoatRoughness = material.pbr.clearcoatRoughness;
    pbrMat.envMapIntensity = material.pbr.envMapIntensity;
    pbrMat.needsUpdate = true;
  }, [material]);

  // Apply Rust-computed 3D scale & plinth floor anchor
  useEffect(() => {
    transformRef.current = studioTransform;
    if (modelGroupRef.current) {
      modelGroupRef.current.scale.setScalar(studioTransform.visualScale);
      modelGroupRef.current.position.y = studioTransform.plinthAnchorY;
    }
  }, [studioTransform]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.wireframe = wireframe;
    }
  }, [wireframe]);

  const handleResetView = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(2.8, 1.7, 3.4);
      controlsRef.current.target.set(0, -0.05, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div className="relative h-full min-h-[420px] w-full overflow-hidden rounded-2xl border border-zinc-800/80 bg-[radial-gradient(ellipse_at_55%_42%,#2e1d15_0%,#171311_48%,#09090a_100%)]">
      {/* Warm foundry museum spotlight halo */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="h-[58vmin] w-[58vmin] rounded-full border border-amber-500/10 bg-[radial-gradient(circle,rgba(251,191,36,0.09)_0%,rgba(180,83,9,0.04)_45%,transparent_72%)]" />
        <div className="absolute h-[78vmin] w-[78vmin] rounded-full border border-white/[0.04]" />
      </div>
      {/* Subtle studio floor & architectural grid backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
      />

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 rounded-full border border-zinc-700/80 bg-zinc-950/80 px-3 py-1.5 backdrop-blur-md">
          <span
            className="h-3 w-3 rounded-full border border-white/25"
            style={{ backgroundColor: material.swatchHex }}
          />
          <span className="text-xs font-medium text-zinc-100">
            {material.name}
          </span>
          {material.isDefault && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              Default
            </span>
          )}
        </div>

        <span className="rounded-full border border-zinc-800 bg-zinc-950/70 px-3 py-1 text-[11px] text-zinc-400 backdrop-blur-md">
          Drag to orbit · Scroll to zoom
        </span>
      </div>

      {/* Three.js Canvas Mount */}
      <div
        ref={containerRef}
        aria-label={`Interactive 3D preview of ${productName} in ${material.name}`}
        className="h-full min-h-[420px] w-full cursor-grab active:cursor-grabbing"
      />

      {/* Bottom HUD */}
      <div className="absolute inset-x-4 bottom-4 z-10 flex items-center justify-between gap-3">
        <div className="pointer-events-none hidden rounded-lg border border-zinc-800/80 bg-zinc-950/75 px-3 py-1.5 text-xs text-zinc-400 backdrop-blur-md sm:block">
          <span className="font-mono text-zinc-200">{productName}</span>
          <span className="mx-2 text-zinc-600">|</span>
          <span>{material.process}</span>
        </div>

        <div className="ml-auto flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/85 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            title={autoRotate ? "Pause rotation" : "Resume rotation"}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              autoRotate
                ? "bg-zinc-800 text-zinc-100"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {autoRotate ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">Orbit</span>
          </button>

          <button
            type="button"
            onClick={() => setWireframe((prev) => !prev)}
            title="Toggle mesh wireframe"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              wireframe
                ? "bg-amber-500/20 text-amber-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Mesh</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            title="Reset camera angle"
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition hover:bg-zinc-800/70 hover:text-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
