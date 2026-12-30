import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  buildInfiniteHorizonSculpture,
  createMetallicTextureSet,
} from './infiniteHorizonGeometry';

// Module-scoped reusable math helpers (zero GC inside animation loop)
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();

// Closed seamless 14-second cinematic push-in loop around & alongside the sculpture
const LOOP_DURATION_SEC = 14.5;

const CAMERA_POS_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0.0, 3.85, 17.8), // Opening wide establishing view
    new THREE.Vector3(6.4, 4.15, 11.4), // Slow push toward sweeping right crest
    new THREE.Vector3(4.6, 2.55, 5.1), // Close-up grazing outer titanium curve
    new THREE.Vector3(1.1, 2.45, 2.8), // Inside opening looking through interlocking arches
    new THREE.Vector3(-4.2, 2.6, 4.8), // Gliding out past left dark graphite vault
    new THREE.Vector3(-7.4, 3.55, 9.8), // Revealing layered thickness & shadow depth
    new THREE.Vector3(-3.8, 4.35, 15.2), // Smooth rising arc back toward start
  ],
  true,
  'catmullrom',
  0.5
);

const CAMERA_LOOK_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0.0, 2.55, -0.8),
    new THREE.Vector3(0.8, 2.6, -1.0),
    new THREE.Vector3(-0.9, 2.75, -1.4),
    new THREE.Vector3(-1.4, 2.85, -3.2),
    new THREE.Vector3(0.8, 2.75, -1.6),
    new THREE.Vector3(0.5, 2.65, -0.6),
    new THREE.Vector3(0.1, 2.55, -0.7),
  ],
  true,
  'catmullrom',
  0.5
);

interface InfiniteHorizonHeroProps {
  className?: string;
}

export function InfiniteHorizonHero({ className = '' }: InfiniteHorizonHeroProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallbackActive, setFallbackActive] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;
    let disposed = false;

    // Detect software WebGL from GPU renderer string only (for rendering cost pacing)
    const isSoftwareGl = (() => {
      try {
        const testCanvas = document.createElement('canvas');
        const gl = testCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setFallbackActive(true);
      return;
    }

    const r = renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    r.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = !isSoftwareGl;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.style.display = 'block';
    r.domElement.style.width = '100%';
    r.domElement.style.height = '100%';

    container.appendChild(r.domElement);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    r.setSize(width, height, false);

    // Scene & Horizon-matched obsidian fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080a09);
    scene.fog = new THREE.FogExp2(0x080a09, 0.032);

    // Studio RoomEnvironment reflection map (mandatory for dark metallic PBR depth)
    const pmremGenerator = new THREE.PMREMGenerator(r);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Camera
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 220);
    CAMERA_POS_CURVE.getPointAt(0, camera.position);
    CAMERA_LOOK_CURVE.getPointAt(0, _camLook);
    camera.lookAt(_camLook);

    // Procedural brushed metal textures
    const textures = createMetallicTextureSet(r.capabilities.getMaxAnisotropy());

    // Build original Infinite Horizon architectural sculpture
    const sculpture = buildInfiniteHorizonSculpture(textures);
    scene.add(sculpture.root);

    // Expansive matte-satin obsidian floor merging smoothly into distant minimal horizon
    const floorGeo = new THREE.CircleGeometry(140, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e0d,
      roughness: 0.48,
      metalness: 0.34,
      envMapIntensity: 0.65,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Distant minimal lime horizon rim arc behind sculpture
    const horizonGeo = new THREE.PlaneGeometry(160, 0.18);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: 0xaedd00,
      transparent: true,
      opacity: 0.18,
    });
    const horizonLine = new THREE.Mesh(horizonGeo, horizonMat);
    horizonLine.position.set(0, 0.18, -36);
    scene.add(horizonLine);

    // Balanced Studio Lighting Rig (Warm-Neutral Key + Cool Graphite Fill + Subtle #AEDD00 Rim)
    const hemi = new THREE.HemisphereLight(0xd8e0dc, 0x090b0a, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf6f8f4, 2.35);
    keyLight.position.set(9, 13, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    const d = 14;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const coolRimLight = new THREE.DirectionalLight(0x9cb4c9, 1.15);
    coolRimLight.position.set(-14, 7, -10);
    scene.add(coolRimLight);

    // Selective lime-green rim accent illuminating interior metallic openings
    const limeRim = new THREE.PointLight(0xaedd00, 14, 24, 1.65);
    limeRim.position.set(0.0, 2.3, -1.8);
    scene.add(limeRim);

    const limeEdgeBack = new THREE.DirectionalLight(0xaedd00, 0.88);
    limeEdgeBack.position.set(-6, 3.2, -16);
    scene.add(limeEdgeBack);

    // Studio softbox panel (skipped on software WebGL for performance)
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xffffff, 2.4, 18, 4.5);
      softbox.position.set(0, 10.5, 6);
      softbox.lookAt(0, 2.2, 0);
      scene.add(softbox);

      const limeSoftbox = new THREE.RectAreaLight(0xaedd00, 1.3, 12, 2.2);
      limeSoftbox.position.set(11, 2.2, -5);
      limeSoftbox.lookAt(0, 2.5, 0);
      scene.add(limeSoftbox);

      r.compile(scene, camera);
    }

    // Gentle damped pointer parallax (desktop only)
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointerTarget.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerTarget.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (disposed || !container || !r) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      r.setSize(w, h, false);
      if (prefersReducedMotion) {
        r.render(scene, camera);
      }
    };
    window.addEventListener('resize', handleResize);

    // Handle WebGL context loss gracefully with static image fallback
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackActive(true);
    };
    r.domElement.addEventListener('webglcontextlost', handleContextLost);

    // Static frame render for reduced-motion preference
    if (prefersReducedMotion) {
      CAMERA_POS_CURVE.getPointAt(0, camera.position);
      CAMERA_LOOK_CURVE.getPointAt(0, _camLook);
      camera.lookAt(_camLook);
      r.render(scene, camera);
    } else {
      // Seamless loop scheduler
      let startMs = performance.now();
      let lastMs = startMs;

      const afterDraw = (cb: () => void) => {
        const gl = r.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      };

      const tick = () => {
        if (disposed) return;

        const now = performance.now();
        const dt = Math.min((now - lastMs) / 1000, 0.05);
        lastMs = now;

        const t = ((now - startMs) / 1000 / LOOP_DURATION_SEC) % 1;

        pointerCurrent.x = THREE.MathUtils.damp(pointerCurrent.x, pointerTarget.x, 3.2, dt);
        pointerCurrent.y = THREE.MathUtils.damp(pointerCurrent.y, pointerTarget.y, 3.2, dt);

        CAMERA_POS_CURVE.getPointAt(t, _camPos);
        CAMERA_LOOK_CURVE.getPointAt(t, _camLook);

        camera.position.set(
          _camPos.x + pointerCurrent.x * 0.65,
          _camPos.y - pointerCurrent.y * 0.35,
          _camPos.z
        );
        camera.lookAt(_camLook);

        // Very subtle sculptural breathing rotation keeps reflections alive
        sculpture.root.rotation.y = Math.sin(t * Math.PI * 2) * 0.055;

        r.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      r.domElement.removeEventListener('webglcontextlost', handleContextLost);

      sculpture.dispose();
      textures.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      horizonGeo.dispose();
      horizonMat.dispose();
      envTex.dispose();
      r.dispose();
      if (r.domElement.parentNode === container) {
        container.removeChild(r.domElement);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#080A09] ${className}`}
    >
      {/* Static high-resolution fallback behind/replacing canvas if WebGL is unavailable */}
      <img
        src="/assets/aistudio/image_8e934473.png"
        alt=""
        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
          fallbackActive ? 'opacity-90' : 'opacity-0'
        }`}
        style={{
          filter: fallbackActive
            ? 'contrast(1.08) brightness(0.76) saturate(0.85)'
            : undefined,
        }}
      />

      {/* Live 3D WebGL Sculpture Stage */}
      {!fallbackActive && <div ref={mountRef} className="absolute inset-0 h-full w-full" />}

      {/* Restrained directional dark legibility scrims (NO backdrop-filter over WebGL!) */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_78%_68%_at_50%_46%,rgba(8,10,9,0.28)_0%,rgba(8,10,9,0.62)_62%,rgba(8,10,9,0.9)_100%)]" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#080A09]/85 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#080A09] via-[#080A09]/65 to-transparent" />
    </div>
  );
}
