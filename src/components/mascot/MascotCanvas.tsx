import { RotateCcw, Sparkles, Compass } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createRobotMascot, type RobotMascotController } from './createRobotMascot';

interface MascotCanvasProps {
  className?: string;
}

export function MascotCanvas({ className = '' }: MascotCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<RobotMascotController | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [interacting, setInteracting] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL guard
    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    // 1. Scene & Camera Setup
    const width = container.clientWidth || 400;
    const height = container.clientHeight || 450;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.35, 3.8);

    // 2. WebGL Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // 3. Studio Environment Map (PMREMGenerator) for Metallic Highlights
    try {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();
    } catch {
      // fallback without RoomEnvironment
    }

    // 4. Cinematic Studio Lighting
    // Warm key light
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(3, 4, 3.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    // Hemisphere sky/ground fill
    const hemiLight = new THREE.HemisphereLight(0xc2f216, 0x070b05, 0.9);
    scene.add(hemiLight);

    // Vibrant InfraX Lime-green rim/backlight
    const limeRimLight = new THREE.DirectionalLight(0xaedd00, 3.5);
    limeRimLight.position.set(-3.5, 2.5, -3);
    scene.add(limeRimLight);

    // Cool white rim light on opposite flank
    const whiteRimLight = new THREE.DirectionalLight(0xffffff, 1.8);
    whiteRimLight.position.set(3.5, 2.0, -2.5);
    scene.add(whiteRimLight);

    // 5. Robot Mascot Model
    const mascot = createRobotMascot();
    controllerRef.current = mascot;
    scene.add(mascot.group);

    // 6. Orbit Controls with Damping
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 5.2;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.target.set(0, 1.25, 0);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.9;
    controls.update();

    controls.addEventListener('start', () => {
      setInteracting(true);
    });
    controls.addEventListener('end', () => {
      setInteracting(false);
    });

    // 7. Mouse / Touch Pointer Tracking
    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e: MouseEvent | TouchEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      let clientX = 0;
      let clientY = 0;
      if ('touches' in e && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else if ('clientX' in e) {
        clientX = (e as MouseEvent).clientX;
        clientY = (e as MouseEvent).clientY;
      }
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
    };

    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('touchmove', onPointerMove, { passive: true });

    // 8. Animation & Render Loop
    let animFrameId = 0;
    const clock = new THREE.Clock();

    function renderLoop() {
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      mascot.update(delta, elapsed, pointer);
      controls.update();
      renderer.render(scene, camera);

      animFrameId = requestAnimationFrame(renderLoop);
    }

    animFrameId = requestAnimationFrame(renderLoop);

    // 9. Resize Handling
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: newW, height: newH } = entry.contentRect;
        if (newW > 0 && newH > 0) {
          camera.aspect = newW / newH;
          camera.updateProjectionMatrix();
          renderer.setSize(newW, newH);
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('touchmove', onPointerMove);
      resizeObserver.disconnect();
      controls.dispose();
      mascot.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update controls autoRotate when state changes
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  const handleWave = () => {
    controllerRef.current?.triggerReaction();
  };

  const handleResetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
      controlsRef.current.target.set(0, 1.25, 0);
      controlsRef.current.update();
    }
  };

  const toggleAutoRotate = () => {
    setAutoRotate((prev) => !prev);
  };

  return (
    <div className={`relative flex flex-col items-center justify-center overflow-hidden select-none ${className}`}>
      {/* 3D WebGL Canvas Mount Container */}
      <div
        ref={mountRef}
        onClick={handleWave}
        className="relative h-full min-h-[440px] w-full cursor-grab active:cursor-grabbing sm:min-h-[500px] lg:min-h-[560px]"
        title="Click or drag to rotate and interact with the InfraX Mascot"
      />

      {/* Floating Interactive Dock */}
      <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 border border-white/15 bg-[#050505]/90 px-3 py-1.5 shadow-2xl backdrop-blur-sm sm:gap-3 sm:px-4 sm:py-2">
        <button
          type="button"
          onClick={handleWave}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 font-sans text-xs font-semibold text-[#AEDD00] transition-colors hover:bg-[#AEDD00]/10"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Wave</span>
        </button>

        <span className="h-3 w-px bg-white/20" />

        <button
          type="button"
          onClick={toggleAutoRotate}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-sans text-xs font-semibold transition-colors ${
            autoRotate ? 'text-[#AEDD00]' : 'text-[#A0A0A0] hover:text-white'
          }`}
          title="Toggle 360° Auto-Rotation"
        >
          <Compass className={`h-3.5 w-3.5 ${autoRotate && !interacting ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} />
          <span>{autoRotate ? 'Rotating' : 'Paused'}</span>
        </button>

        <span className="h-3 w-px bg-white/20" />

        <button
          type="button"
          onClick={handleResetCamera}
          className="inline-flex items-center gap-1.5 px-2 py-1 font-sans text-xs font-semibold text-[#A0A0A0] transition-colors hover:text-white"
          title="Reset View Position"
        >
          <RotateCcw className="h-3 w-3" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Drag Hint Banner */}
      <div className="pointer-events-none absolute top-4 right-4 z-10 border border-white/10 bg-[#111111]/85 px-3 py-1 font-sans text-xs font-medium text-[#A0A0A0]">
        Drag to Orbit 360° · Click to Wave
      </div>
    </div>
  );
}
