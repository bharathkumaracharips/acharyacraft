"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export interface LifecycleSceneSpec {
  color: number;
  wireframe: boolean;
  metalness: number;
  roughness: number;
  speed: number;
  ringColor: number;
}

interface LifecycleThreeStageProps {
  sceneSpec: LifecycleSceneSpec;
}

export function LifecycleThreeStage({ sceneSpec }: LifecycleThreeStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const specRef = useRef<LifecycleSceneSpec>(sceneSpec);

  useEffect(() => {
    specRef.current = sceneSpec;
  }, [sceneSpec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;

    let animId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
      });
    } catch {
      return;
    }

    const parent = canvas.parentElement;
    const width = parent.clientWidth || 640;
    const height = parent.clientHeight || 384;
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 4.4);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.8);
    keyLight.position.set(3, 4, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffb59f, 1.1);
    rimLight.position.set(-3, -2, -2);
    scene.add(rimLight);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));

    const sculptGeo = new THREE.TorusKnotGeometry(0.82, 0.26, 140, 24, 2, 3);
    const sculptMat = new THREE.MeshStandardMaterial({
      color: specRef.current.color,
      metalness: specRef.current.metalness,
      roughness: specRef.current.roughness,
      wireframe: specRef.current.wireframe,
    });
    const sculptMesh = new THREE.Mesh(sculptGeo, sculptMat);
    sculptMesh.position.y = 0.28;
    scene.add(sculptMesh);

    const baseGeo = new THREE.CylinderGeometry(1.15, 1.32, 0.22, 32);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x31302d,
      metalness: 0.4,
      roughness: 0.5,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.92;
    scene.add(baseMesh);

    const ringGeo = new THREE.TorusGeometry(1.65, 0.018, 12, 80);
    const ringMat = new THREE.MeshBasicMaterial({
      color: specRef.current.ringColor,
      transparent: true,
      opacity: 0.55,
    });
    const orbitRing = new THREE.Mesh(ringGeo, ringMat);
    orbitRing.rotation.x = Math.PI / 2.4;
    orbitRing.position.y = 0.2;
    scene.add(orbitRing);

    const onResize = () => {
      if (!canvas.parentElement || !renderer) return;
      const w = canvas.parentElement.clientWidth;
      const h = canvas.parentElement.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    };
    window.addEventListener("resize", onResize);

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const cur = specRef.current;
      sculptMat.color.setHex(cur.color);
      sculptMat.wireframe = cur.wireframe;
      sculptMat.metalness = cur.metalness;
      sculptMat.roughness = cur.roughness;
      ringMat.color.setHex(cur.ringColor);

      sculptMesh.rotation.y += cur.speed;
      sculptMesh.rotation.x = Math.sin(Date.now() * 0.001) * 0.12;
      orbitRing.rotation.z += cur.speed * 0.6;
      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      sculptGeo.dispose();
      sculptMat.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer?.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
}
