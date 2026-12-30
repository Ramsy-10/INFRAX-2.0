import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createTrophySculpture, type TrophySculptureController } from './createTrophySculpture';

interface Trophy3DCanvasProps {
  prefersReducedMotion?: boolean;
  className?: string;
}

export function Trophy3DCanvas({
  prefersReducedMotion = false,
  className = '',
}: Trophy3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const trophyRef = useRef<TrophySculptureController | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / Math.max(height, 1), 0.1, 30);
    camera.position.set(0, 0.2, 4.2);
    camera.lookAt(0, 0, 0);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 1.4;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xfffaed, 0x0f110f, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5d6, 3.2);
    keyLight.position.set(3.5, 4.2, 3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xaedd00, 1.2);
    fillLight.position.set(-3.5, 2.0, 2.5);
    scene.add(fillLight);

    const trophy = createTrophySculpture();
    trophyRef.current = trophy;
    scene.add(trophy.group);

    const pointer = { x: 0, y: 0 };
    let isDragging = false;
    let prevMouseX = 0;
    let prevMouseY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevMouseX;
      const dy = e.clientY - prevMouseY;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;

      pointer.x = THREE.MathUtils.clamp(pointer.x + dx * 0.008, -1.5, 1.5);
      pointer.y = THREE.MathUtils.clamp(pointer.y + dy * 0.008, -1.5, 1.5);
    };

    const handlePointerUp = () => {
      isDragging = false;
    };

    container.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;
      elapsed += dt;

      if (!isDragging) {
        pointer.x = THREE.MathUtils.damp(pointer.x, 0, 2.5, dt);
        pointer.y = THREE.MathUtils.damp(pointer.y, 0, 2.5, dt);
      }

      trophy.update(dt, elapsed, pointer, prefersReducedMotion);
      renderer.render(scene, camera);

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          camera.aspect = w / Math.max(h, 1);
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);

      trophy.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [prefersReducedMotion]);

  if (webglError) {
    return (
      <div className={`flex items-center justify-center rounded-2xl border border-[#AEDD00]/30 bg-[#151715] p-8 text-center ${className}`}>
        <div>
          <span className="font-display text-2xl font-bold text-[#AEDD00]">🏆</span>
          <p className="mt-2 font-display text-lg font-semibold text-[#F4F5F0]">
            People&apos;s Choice Award Trophy
          </p>
          <p className="mt-1 font-sans text-xs text-[#92978F]">
            Sculptural Golden Film Reel
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label="Interactive 3D People's Choice Award Trophy"
      className={`relative h-full w-full cursor-grab active:cursor-grabbing ${className}`}
    />
  );
}
