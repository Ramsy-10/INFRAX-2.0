import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { createCuteRobot, type CuteRobotController } from './createCuteRobot';
import { HeroRobotFallback } from './HeroRobotFallback';

interface HeroRobotCanvasProps {
  prefersReducedMotion?: boolean;
  className?: string;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

function detectWebGLSupport(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { supported: false, isSoftwareGl: false };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

export function HeroRobotCanvas({
  prefersReducedMotion = false,
  className = '',
}: HeroRobotCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const robotRef = useRef<CuteRobotController | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const reducedMotionRef = useRef(
    prefersReducedMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
  const requestRenderRef = useRef<(() => void) | null>(null);
  const resumeLoopRef = useRef<(() => void) | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    const mediaMatches =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    reducedMotionRef.current = prefersReducedMotion || mediaMatches;
    if (reducedMotionRef.current) {
      requestRenderRef.current?.();
    } else {
      resumeLoopRef.current?.();
    }
  }, [prefersReducedMotion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectWebGLSupport();
    if (!supported) {
      setWebglUnavailable(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const width = container.clientWidth || 440;
    const height = container.clientHeight || 480;
    const isMobileViewport = window.innerWidth < 768;

    const scene = new THREE.Scene();

    const baseCameraZ = isMobileViewport ? 4.4 : 4.05;
    const camera = new THREE.PerspectiveCamera(36, width / Math.max(height, 1), 0.1, 40);
    camera.position.set(0, 0.08, baseCameraZ);
    camera.lookAt(0, 0.04, 0);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    // High-contrast studio environment for crisp metallic silver & graphite reflections
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x050608);

    const softboxGeo = new THREE.PlaneGeometry(1, 1);
    const makeLightPanel = (
      colorHex: number,
      w: number,
      h: number,
      pos: [number, number, number]
    ) => {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(softboxGeo, mat);
      mesh.scale.set(w, h, 1);
      mesh.position.set(...pos);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
      return mat;
    };

    const envMaterials = [
      makeLightPanel(0xffffff, 6.8, 2.4, [-4.4, 4.2, 4.8]),
      makeLightPanel(0xf3f6fa, 5.6, 3.2, [5.2, 2.6, 3.4]),
      makeLightPanel(0xd7dee6, 7.0, 1.4, [0.0, -5.0, 3.5]),
      makeLightPanel(0xffffff, 2.4, 7.6, [-5.6, -0.5, -1.5]),
      makeLightPanel(0xc8d0da, 4.2, 4.2, [3.2, -3.6, -4.5]),
      makeLightPanel(0xaedd00, 1.1, 4.2, [-3.8, -3.2, -3.5]),
    ];

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envTexture = pmremGenerator.fromScene(envScene, 0.032).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 1.4;
    pmremGenerator.dispose();
    softboxGeo.dispose();
    envMaterials.forEach((m) => m.dispose());

    // Balanced Studio 3-Point Rig + Subtle Lime Rim
    const hemiLight = new THREE.HemisphereLight(0xf6f8fa, 0x090b0d, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(3.6, 4.2, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -2.4;
      keyLight.shadow.camera.right = 2.4;
      keyLight.shadow.camera.top = 2.4;
      keyLight.shadow.camera.bottom = -2.4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const coolFillLight = new THREE.DirectionalLight(0xa6b5c6, 1.0);
    coolFillLight.position.set(-4.2, 1.8, 2.8);
    scene.add(coolFillLight);

    const ivoryRimLight = new THREE.DirectionalLight(0xf0f2f5, 1.45);
    ivoryRimLight.position.set(2.4, 2.8, -3.4);
    scene.add(ivoryRimLight);

    const limeRimLight = new THREE.DirectionalLight(0xaedd00, 0.65);
    limeRimLight.position.set(-3.2, -2.0, -2.8);
    scene.add(limeRimLight);

    let rectSoftboxTop: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      rectSoftboxTop = new THREE.RectAreaLight(0xffffff, 2.2, 3.6, 1.6);
      rectSoftboxTop.position.set(-1.2, 3.6, 3.8);
      rectSoftboxTop.lookAt(0, 0, 0);
      scene.add(rectSoftboxTop);

      const rectSoftboxSide = new THREE.RectAreaLight(0xf0f4f8, 1.7, 1.5, 3.6);
      rectSoftboxSide.position.set(3.8, -0.4, 2.8);
      rectSoftboxSide.lookAt(0, 0, 0);
      scene.add(rectSoftboxSide);
    }

    cameraRef.current = camera;

    const robot = createCuteRobot();
    robotRef.current = robot;
    scene.add(robot.group);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer tracking + raycasting for hover cursor & click/tap-to-explode
    const heroScopeEl = (container.closest('section') as HTMLElement | null) || container;
    const pointerTarget = { x: 0, y: 0, proximity: 0, isHovered: false };
    let hasPointerEngaged = false;
    let lastTouchTimestamp = 0;
    let lastHoverRaycast = 0;

    const updateNdcFromEvent = (clientX: number, clientY: number): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return true;
    };

    const hitTestRobot = (clientX: number, clientY: number): boolean => {
      if (!updateNdcFromEvent(clientX, clientY)) return false;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(robot.getRaycastTargets(), false);
      return hits.length > 0;
    };

    const updateFromClientCoords = (clientX: number, clientY: number) => {
      const rect = heroScopeEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const stageRect = renderer.domElement.getBoundingClientRect();
      const stageCenterX = stageRect.left + stageRect.width * 0.5;
      const stageCenterY = stageRect.top + stageRect.height * 0.5;

      const dx = clientX - stageCenterX;
      const dy = clientY - stageCenterY;
      const maxDim = Math.max(rect.width * 0.55, 320);

      pointerTarget.x = THREE.MathUtils.clamp(dx / maxDim, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(dy / (rect.height * 0.5), -1, 1);

      const distToRobot = Math.hypot(dx, dy);
      pointerTarget.proximity = THREE.MathUtils.clamp(1 - distToRobot / (maxDim * 0.85), 0, 1);
      hasPointerEngaged = true;
    };

    const handleTouchActivity = () => {
      lastTouchTimestamp = performance.now();
      hasPointerEngaged = false;
      pointerTarget.x = 0;
      pointerTarget.y = 0;
      pointerTarget.proximity = 0;
      pointerTarget.isHovered = false;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        handleTouchActivity();
        return;
      }
      if (performance.now() - lastTouchTimestamp < 600) return;
      updateFromClientCoords(e.clientX, e.clientY);

      const now = performance.now();
      if (now - lastHoverRaycast >= 40) {
        lastHoverRaycast = now;
        const hovering = hitTestRobot(e.clientX, e.clientY);
        pointerTarget.isHovered = hovering;
        renderer.domElement.style.cursor = hovering ? 'pointer' : '';
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (performance.now() - lastTouchTimestamp < 600) return;
      updateFromClientCoords(e.clientX, e.clientY);
    };

    const resetPointer = () => {
      hasPointerEngaged = false;
      pointerTarget.x = 0;
      pointerTarget.y = 0;
      pointerTarget.proximity = 0;
      pointerTarget.isHovered = false;
      renderer.domElement.style.cursor = '';
    };

    let downX = 0;
    let downY = 0;
    let downTime = 0;

    const handleCanvasPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    };

    const handleCanvasPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      const duration = performance.now() - downTime;
      if (moved > 10 || duration > 500) return;

      if (hitTestRobot(e.clientX, e.clientY) || robot.isExploded()) {
        robot.triggerReaction();
        if (reducedMotionRef.current) {
          startPulseForReducedMotion();
        }
      }
    };

    heroScopeEl.addEventListener('touchstart', handleTouchActivity, { passive: true });
    heroScopeEl.addEventListener('pointermove', handlePointerMove, { passive: true, capture: true });
    heroScopeEl.addEventListener('mousemove', handleMouseMove, { passive: true, capture: true });
    heroScopeEl.addEventListener('pointerleave', resetPointer);
    heroScopeEl.addEventListener('mouseleave', resetPointer);
    window.addEventListener('blur', resetPointer);
    renderer.domElement.addEventListener('pointerdown', handleCanvasPointerDown, { passive: true });
    renderer.domElement.addEventListener('pointerup', handleCanvasPointerUp, { passive: true });

    let isVisible = true;
    let isTabVisible = !document.hidden;
    let isLoopRunning = false;
    let frameId = 0;
    let isDisposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const updateState = {
      x: 0,
      y: 0,
      active: 0,
      proximity: 0,
      isHovered: false,
      isMobileIdle: isMobileViewport,
    };

    const isRenderActive = () => isVisible && isTabVisible && !isDisposed;

    const afterDraw = (cb: () => void) => {
      if (isDisposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (!isRenderActive()) return;
      frameId = requestAnimationFrame(() => {
        if (isDisposed) return;
        camera.position.set(0, 0.08, baseCameraZ);
        camera.lookAt(0, 0.04, 0);
        robot.update(0, elapsed, updateState, true);
        renderer.render(scene, camera);
      });
    };
    requestRenderRef.current = requestRender;

    const startPulseForReducedMotion = () => {
      if (!isRenderActive()) return;
      let pulseLast = performance.now();
      const stepPulse = (now: number) => {
        if (isDisposed || !isRenderActive()) return;
        const dt = Math.min(Math.max((now - pulseLast) / 1000, 0), 0.05);
        pulseLast = now;
        robot.update(dt, elapsed, updateState, true);
        renderer.render(scene, camera);
        if (robot.isExploded()) {
          frameId = requestAnimationFrame(stepPulse);
        }
      };
      frameId = requestAnimationFrame(stepPulse);
    };

    const tick = (now?: number) => {
      if (!isRenderActive()) {
        isLoopRunning = false;
        return;
      }
      if (reducedMotionRef.current) {
        isLoopRunning = false;
        camera.position.set(0, 0.08, baseCameraZ);
        camera.lookAt(0, 0.04, 0);
        robot.update(0, elapsed, updateState, true);
        renderer.render(scene, camera);
        return;
      }

      isLoopRunning = true;
      const currentTime = typeof now === 'number' ? now : performance.now();
      const dt = Math.min(Math.max((currentTime - lastTime) / 1000, 0), 0.05);
      lastTime = currentTime;
      elapsed += dt;

      const targetActive = hasPointerEngaged ? 1 : 0;
      updateState.active = THREE.MathUtils.damp(updateState.active, targetActive, 3.0, dt);
      updateState.x = THREE.MathUtils.damp(
        updateState.x,
        hasPointerEngaged ? pointerTarget.x : 0,
        3.2,
        dt
      );
      updateState.y = THREE.MathUtils.damp(
        updateState.y,
        hasPointerEngaged ? pointerTarget.y : 0,
        3.2,
        dt
      );
      updateState.proximity = THREE.MathUtils.damp(
        updateState.proximity,
        hasPointerEngaged ? pointerTarget.proximity : 0,
        3.0,
        dt
      );
      updateState.isHovered = pointerTarget.isHovered;
      updateState.isMobileIdle = window.innerWidth < 768;

      // Subtle camera parallax reinforcing 3D depth
      camera.position.x = updateState.x * 0.12 * updateState.active;
      camera.position.y = 0.08 - updateState.y * 0.08 * updateState.active;
      camera.position.z = baseCameraZ;
      camera.lookAt(0, 0.04, 0);

      // Subtle cursor-responsive studio key lighting
      keyLight.position.x = 3.6 + updateState.x * 1.1;
      keyLight.position.y = 4.2 - updateState.y * 0.9;
      if (rectSoftboxTop) {
        rectSoftboxTop.position.x = -1.2 + updateState.x * 0.85;
        rectSoftboxTop.lookAt(0, 0, 0);
      }

      robot.update(dt, elapsed, updateState, false);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => tick());
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (!isRenderActive() || reducedMotionRef.current || isLoopRunning) return;
      lastTime = performance.now();
      isLoopRunning = true;
      frameId = requestAnimationFrame(tick);
    };

    resumeLoopRef.current = startLoop;

    const handleTabVisibilityChange = () => {
      isTabVisible = !document.hidden;
      if (!isTabVisible) {
        isLoopRunning = false;
      } else if (isVisible) {
        if (reducedMotionRef.current) {
          requestRender();
        } else {
          startLoop();
        }
      }
    };
    document.addEventListener('visibilitychange', handleTabVisibilityChange);

    let visibilityObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      visibilityObserver = new IntersectionObserver(
        ([entry]) => {
          const next = entry.isIntersecting;
          if (next && !isVisible) {
            isVisible = true;
            if (isTabVisible && !reducedMotionRef.current) {
              startLoop();
            }
          } else {
            isVisible = next;
            if (!next) isLoopRunning = false;
          }
        },
        { threshold: 0.01 }
      );
      visibilityObserver.observe(container);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: newW, height: newH } = entry.contentRect;
        if (newW > 0 && newH > 0) {
          camera.aspect = newW / Math.max(newH, 1);
          camera.updateProjectionMatrix();
          renderer.setSize(newW, newH);
          if (reducedMotionRef.current) {
            requestRender();
          }
        }
      }
    });
    resizeObserver.observe(container);

    if (reducedMotionRef.current) {
      requestRender();
    } else if (isRenderActive()) {
      startLoop();
    }

    return () => {
      isDisposed = true;
      isLoopRunning = false;
      requestRenderRef.current = null;
      resumeLoopRef.current = null;
      cameraRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      visibilityObserver?.disconnect();
      resizeObserver.disconnect();
      heroScopeEl.removeEventListener('touchstart', handleTouchActivity);
      heroScopeEl.removeEventListener('pointermove', handlePointerMove, { capture: true });
      heroScopeEl.removeEventListener('mousemove', handleMouseMove, { capture: true });
      heroScopeEl.removeEventListener('pointerleave', resetPointer);
      heroScopeEl.removeEventListener('mouseleave', resetPointer);
      window.removeEventListener('blur', resetPointer);
      renderer.domElement.removeEventListener('pointerdown', handleCanvasPointerDown);
      renderer.domElement.removeEventListener('pointerup', handleCanvasPointerUp);
      document.removeEventListener('visibilitychange', handleTabVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      robot.dispose();
      robotRef.current = null;
      envTexture.dispose();
      renderer.dispose();

      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div className={`relative h-full w-full overflow-hidden ${className}`}>
        <HeroRobotFallback />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label="Interactive InfraX 2027 futuristic 3D robot — click or tap to disassemble and reassemble"
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
    />
  );
}
