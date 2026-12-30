import * as THREE from 'three';
import { buildCuteRobotScene } from './buildCuteRobotModel';

export interface RobotUpdateState {
  x: number;
  y: number;
  active: number;
  proximity: number;
  isHovered: boolean;
  isMobileIdle: boolean;
}

export interface CuteRobotController {
  group: THREE.Group;
  getRaycastTargets: () => THREE.Object3D[];
  isExploded: () => boolean;
  update: (
    delta: number,
    elapsed: number,
    state: RobotUpdateState,
    reducedMotion: boolean
  ) => void;
  triggerReaction: () => void;
  dispose: () => void;
}

interface ExplodablePartRuntime {
  obj: THREE.Object3D;
  homePos: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  explodeDir: THREE.Vector3;
  explodeDist: number;
  angVel: THREE.Vector3;
  velocity: THREE.Vector3;
  currentPos: THREE.Vector3;
  peakPos: THREE.Vector3;
  peakQuat: THREE.Quaternion;
  stagger: number;
}

const _identityQuat = new THREE.Quaternion();
const _spinEuler = new THREE.Euler();
const _spinQuat = new THREE.Quaternion();
const _tempQuat = new THREE.Quaternion();

function easeInOutQuint(t: number): number {
  return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

function createRadialGlowTexture(
  innerColor: string,
  midColor: string,
  outerColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Interactive 3D Robot Controller:
 * - Natural floating & subtle mechanical idle movement
 * - Realistic upper/lower eyelid blinking (random intervals + occasional double blink)
 * - Smooth eye gaze & head/body cursor tracking with natural return on mouse leave
 * - Click-to-explode mechanical disassembly & seamless auto-reconstruction
 */
export function createCuteRobot(loadedScene?: THREE.Group): CuteRobotController {
  const root = loadedScene || buildCuteRobotScene();
  if (!root.name) {
    root.name = 'InfraX_Hero_Robot';
  }

  const disposables: Array<{ dispose: () => void }> = [];
  if (root.userData.extraTexture instanceof THREE.Texture) {
    disposables.push(root.userData.extraTexture);
  }

  let limeGlowMat: THREE.MeshStandardMaterial | null = null;
  let limeIrisMat: THREE.MeshStandardMaterial | null = null;
  const raycastTargets: THREE.Object3D[] = [];
  const explodableParts: ExplodablePartRuntime[] = [];

  root.traverse((obj) => {
    if (obj.userData.explodable) {
      const dir =
        obj.userData.explodeDir instanceof THREE.Vector3
          ? obj.userData.explodeDir.clone()
          : new THREE.Vector3(0, 1, 0);
      const dist = typeof obj.userData.explodeDist === 'number' ? obj.userData.explodeDist : 0.5;
      const spin =
        obj.userData.explodeSpin instanceof THREE.Vector3
          ? obj.userData.explodeSpin.clone()
          : new THREE.Vector3(0.5, 0.5, 0.5);

      explodableParts.push({
        obj,
        homePos: obj.position.clone(),
        homeQuat: obj.quaternion.clone(),
        explodeDir: dir,
        explodeDist: dist,
        angVel: spin,
        velocity: new THREE.Vector3(),
        currentPos: obj.position.clone(),
        peakPos: obj.position.clone(),
        peakQuat: obj.quaternion.clone(),
        stagger: Math.min(0.2, dist * 0.22),
      });
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    raycastTargets.push(mesh);

    if (mesh.geometry) {
      disposables.push(mesh.geometry);
    }

    const isEmissiveAccent =
      mesh.name.includes('Eye') ||
      mesh.name.includes('Glint') ||
      mesh.name.includes('Iris') ||
      mesh.name.includes('Lid') ||
      mesh.name.includes('Cheek') ||
      mesh.name.includes('Ring') ||
      mesh.name.includes('Tip') ||
      mesh.name === 'BadgeCore';

    mesh.castShadow = !isEmissiveAccent;
    mesh.receiveShadow = !isEmissiveAccent;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((mat) => {
      if (!mat) return;
      disposables.push(mat);

      if (mat instanceof THREE.MeshStandardMaterial) {
        if (mat.name === 'LimeGlow') {
          mat.emissiveIntensity = 1.75;
          limeGlowMat = mat;
        } else if (mat.name === 'LimeIris') {
          mat.emissiveIntensity = 2.05;
          limeIrisMat = mat;
        }
      }
    });
  });

  // Articulated hierarchy references
  const floatGroup = root.getObjectByName('FloatGroup') || root;
  const bodyGroup = root.getObjectByName('Body') || floatGroup;
  const neckGroup = root.getObjectByName('Neck') || bodyGroup;
  const headPivot = root.getObjectByName('Head') || neckGroup;
  const faceGazeGroup = root.getObjectByName('Eyes') || headPivot;
  const leftEyePivot = root.getObjectByName('LeftEye') || faceGazeGroup;
  const rightEyePivot = root.getObjectByName('RightEye') || faceGazeGroup;
  const leftEye = root.getObjectByName('LeftEyeMesh') || leftEyePivot;
  const rightEye = root.getObjectByName('RightEyeMesh') || rightEyePivot;
  const leftIris = root.getObjectByName('LeftIris');
  const rightIris = root.getObjectByName('RightIris');
  const leftGlint = root.getObjectByName('LeftGlint');
  const rightGlint = root.getObjectByName('RightGlint');
  const leftUpperLid = root.getObjectByName('LeftUpperLid');
  const leftLowerLid = root.getObjectByName('LeftLowerLid');
  const rightUpperLid = root.getObjectByName('RightUpperLid');
  const rightLowerLid = root.getObjectByName('RightLowerLid');
  const leftArmPivot = root.getObjectByName('LeftArm');
  const rightArmPivot = root.getObjectByName('RightArm');
  const antennaGroup = root.getObjectByName('Antenna');
  const badgeCore = root.getObjectByName('BadgeCore');

  const eyesHomePos = faceGazeGroup.position.clone();

  bodyGroup.rotation.order = 'YXZ';
  neckGroup.rotation.order = 'YXZ';
  headPivot.rotation.order = 'YXZ';
  leftEyePivot.rotation.order = 'YXZ';
  rightEyePivot.rotation.order = 'YXZ';

  // Subtle eye halo & ambient glow inside visor + floor contact shadow
  const eyeHaloTex = createRadialGlowTexture(
    'rgba(217, 255, 77, 0.44)',
    'rgba(174, 221, 0, 0.14)',
    'rgba(174, 221, 0, 0)'
  );
  disposables.push(eyeHaloTex);
  const eyeHaloGeo = new THREE.PlaneGeometry(0.36, 0.36);
  disposables.push(eyeHaloGeo);
  const eyeHaloMat = new THREE.MeshBasicMaterial({
    map: eyeHaloTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.65,
  });
  disposables.push(eyeHaloMat);

  const leftHalo = new THREE.Mesh(eyeHaloGeo, eyeHaloMat);
  leftHalo.name = 'LeftEyeHalo';
  leftHalo.position.set(-0.182, 0, -0.005);
  faceGazeGroup.add(leftHalo);

  const rightHalo = new THREE.Mesh(eyeHaloGeo, eyeHaloMat);
  rightHalo.name = 'RightEyeHalo';
  rightHalo.position.set(0.182, 0, -0.005);
  faceGazeGroup.add(rightHalo);

  const hoverPointLight = new THREE.PointLight(0xaedd00, 0.75, 2.4, 1.6);
  hoverPointLight.position.set(0, -0.64, 0.15);
  bodyGroup.add(hoverPointLight);

  const faceGlowLight = new THREE.PointLight(0xaedd00, 0.85, 2.2, 1.8);
  faceGlowLight.position.set(0, 0, 0.62);
  headPivot.add(faceGlowLight);

  const shadowTex = createRadialGlowTexture(
    'rgba(174, 221, 0, 0.14)',
    'rgba(12, 14, 16, 0.44)',
    'rgba(0, 0, 0, 0)'
  );
  disposables.push(shadowTex);

  const shadowGeo = new THREE.PlaneGeometry(1.9, 1.9);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowGeo);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  disposables.push(shadowMat);

  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.name = 'RobotContactShadow';
  contactShadow.position.set(0, -1.16, 0);
  root.add(contactShadow);

  // ---------------------------------------------------------------------------
  // Eyelid Blinking, Idle Micro-Glances & Click-to-Explode Assembly State
  // ---------------------------------------------------------------------------
  const nextBlinkInterval = () => 2.8 + Math.random() * 3.2;
  let blinkCooldown = 2.4 + Math.random() * 1.8;
  let blinkElapsed = -1;
  let blinkDuration = 0.165;
  let pendingDoubleBlink = false;

  // Idle subtle eye glance state
  let glanceCooldown = 2.5 + Math.random() * 2.5;
  let glanceTargetX = 0;
  let glanceTargetY = 0;
  let currentGlanceX = 0;
  let currentGlanceY = 0;

  // One-shot initial welcoming head tilt
  const GREETING_DELAY = 0.3;
  const GREETING_TILT_DURATION = 1.6;
  let greetingElapsed = 0;
  let greetingDone = false;

  // Hover state
  let hoverLevel = 0;

  // Occasional curious idle head tilt
  let idleTiltCooldown = 5.0 + Math.random() * 3.5;
  let idleTiltTimer = 0;
  let idleTiltDuration = 2.6;
  let idleTiltTargetZ = 0;
  let idleTiltTargetY = 0;
  let currentIdleTiltZ = 0;
  let currentIdleTiltY = 0;

  // Explosion / Reassembly state machine
  type AssemblyPhase = 'assembled' | 'exploding' | 'reassembling' | 'reducedPulse';
  let assemblyPhase: AssemblyPhase = 'assembled';
  let phaseElapsed = 0;
  const EXPLODE_HOLD_DURATION = 1.45;
  const REASSEMBLE_DURATION = 1.35;
  const REDUCED_PULSE_DURATION = 0.65;
  let explodeBlend = 0;

  let delayedCursorX = 0;
  let delayedCursorY = 0;
  let lastReducedMotion = false;

  let headRotX = 0;
  let headRotY = -0.05;
  let headRotZ = 0;
  let neckRotX = 0;
  let neckRotY = -0.01;
  let neckRotZ = 0;
  let bodyRotX = 0;
  let bodyRotY = -0.025;
  let bodyRotZ = 0;
  let gazeX = 0;
  let gazeY = 0;
  let eyeFocusScale = 1;
  let eyeCant = 0.045;

  function startReassembly() {
    assemblyPhase = 'reassembling';
    phaseElapsed = 0;
    for (const part of explodableParts) {
      part.peakPos.copy(part.obj.position);
      part.peakQuat.copy(part.obj.quaternion);
    }
  }

  function triggerReaction() {
    if (lastReducedMotion) {
      assemblyPhase = 'reducedPulse';
      phaseElapsed = 0;
      return;
    }

    if (assemblyPhase === 'exploding' && phaseElapsed > 0.35) {
      startReassembly();
      return;
    }

    if (assemblyPhase === 'reassembling' && phaseElapsed < REASSEMBLE_DURATION * 0.45) {
      return;
    }

    assemblyPhase = 'exploding';
    phaseElapsed = 0;

    // Blink briefly at moment of burst
    blinkElapsed = 0;
    blinkDuration = 0.14;
    pendingDoubleBlink = false;

    for (const part of explodableParts) {
      const impulse = part.explodeDist * 3.15;
      part.velocity.copy(part.explodeDir).multiplyScalar(impulse);
      part.currentPos.copy(part.homePos);
    }
  }

  function isExploded() {
    return assemblyPhase !== 'assembled';
  }

  function applyEyelids(blinkAmount: number, hoverSmile: number) {
    // Upper eyelid sweeps smoothly down from top brow; lower eyelid rises gently to meet it
    const upperScaleY = THREE.MathUtils.clamp(0.02 + blinkAmount * 1.12, 0.02, 1.16);
    const lowerScaleY = THREE.MathUtils.clamp(
      0.02 + hoverSmile * 0.16 + blinkAmount * 0.94,
      0.02,
      1.04
    );

    if (leftUpperLid) leftUpperLid.scale.set(1, upperScaleY, 1);
    if (rightUpperLid) rightUpperLid.scale.set(1, upperScaleY, 1);
    if (leftLowerLid) leftLowerLid.scale.set(1, lowerScaleY, 1);
    if (rightLowerLid) rightLowerLid.scale.set(1, lowerScaleY, 1);
  }

  function update(
    delta: number,
    elapsed: number,
    state: RobotUpdateState,
    reducedMotion: boolean
  ) {
    const safeDelta = Math.min(Math.max(delta, 0), 0.05);
    lastReducedMotion = reducedMotion;
    const active = state.isMobileIdle ? 0 : THREE.MathUtils.clamp(state.active, 0, 1);
    const proximity = state.isMobileIdle ? 0 : THREE.MathUtils.clamp(state.proximity, 0, 1);
    const normX = THREE.MathUtils.clamp(state.x, -1, 1);
    const normY = THREE.MathUtils.clamp(state.y, -1, 1);

    if (reducedMotion) {
      greetingDone = true;
      floatGroup.position.set(0, 0.1, 0);

      if (assemblyPhase === 'reducedPulse') {
        phaseElapsed += safeDelta;
        const p = Math.min(1, phaseElapsed / REDUCED_PULSE_DURATION);
        const pulse = Math.sin(p * Math.PI);
        bodyGroup.scale.setScalar(1 + pulse * 0.035);
        if (p >= 1) {
          assemblyPhase = 'assembled';
          bodyGroup.scale.setScalar(1);
        }
      } else {
        bodyGroup.scale.setScalar(1);
      }

      for (const part of explodableParts) {
        part.obj.position.copy(part.homePos);
        part.obj.quaternion.copy(part.homeQuat);
      }

      headPivot.rotation.set(
        normY * 0.14 * active,
        THREE.MathUtils.lerp(-0.05, normX * 0.28, active),
        -normX * 0.045 * active
      );
      neckGroup.rotation.set(normY * 0.03 * active, normX * 0.05 * active, 0);
      bodyGroup.rotation.set(
        normY * 0.04 * active,
        THREE.MathUtils.lerp(-0.025, normX * 0.09, active),
        0
      );
      faceGazeGroup.position.set(
        eyesHomePos.x + THREE.MathUtils.clamp(normX * 0.05 * active, -0.06, 0.06),
        eyesHomePos.y + THREE.MathUtils.clamp(-normY * 0.028 * active, -0.034, 0.034),
        eyesHomePos.z
      );
      leftEyePivot.rotation.set(-normY * 0.1 * active, normX * 0.14 * active, 0);
      rightEyePivot.rotation.set(-normY * 0.1 * active, normX * 0.14 * active, 0);
      applyEyelids(0, 0);
      if (leftArmPivot) leftArmPivot.rotation.set(0, 0, 0.14);
      if (rightArmPivot) rightArmPivot.rotation.set(0, 0, -0.14);
      contactShadow.scale.setScalar(1);
      return;
    }

    // 0. Advance explosion / reassembly blend
    const isAssemblingOrExploded = assemblyPhase !== 'assembled';
    explodeBlend = THREE.MathUtils.damp(
      explodeBlend,
      assemblyPhase === 'exploding' ? 1 : 0,
      assemblyPhase === 'exploding' ? 6.0 : 3.4,
      safeDelta
    );

    if (assemblyPhase === 'exploding') {
      phaseElapsed += safeDelta;
      const drag = Math.exp(-3.1 * safeDelta);
      const rotDrag = Math.exp(-2.1 * safeDelta);

      for (const part of explodableParts) {
        part.velocity.multiplyScalar(drag);
        part.currentPos.addScaledVector(part.velocity, safeDelta);
        part.currentPos.y += Math.sin(elapsed * 1.5 + part.homePos.x * 4) * 0.015 * safeDelta;
        part.obj.position.copy(part.currentPos);

        part.angVel.multiplyScalar(rotDrag);
        _spinEuler.set(
          part.angVel.x * safeDelta,
          part.angVel.y * safeDelta,
          part.angVel.z * safeDelta
        );
        _spinQuat.setFromEuler(_spinEuler);
        part.obj.quaternion.multiply(_spinQuat);
      }

      if (phaseElapsed >= EXPLODE_HOLD_DURATION) {
        startReassembly();
      }
    } else if (assemblyPhase === 'reassembling') {
      phaseElapsed += safeDelta;
      let allDone = true;

      for (const part of explodableParts) {
        const localTime = Math.max(0, phaseElapsed - part.stagger);
        const span = Math.max(0.4, REASSEMBLE_DURATION - part.stagger);
        const rawT = Math.min(1, localTime / span);
        if (rawT < 1) allDone = false;

        const eased = easeInOutQuint(rawT);
        part.obj.position.lerpVectors(part.peakPos, part.homePos, eased);
        _tempQuat.copy(part.peakQuat).slerp(part.homeQuat, eased);
        part.obj.quaternion.copy(_tempQuat);
      }

      if (allDone) {
        assemblyPhase = 'assembled';
        for (const part of explodableParts) {
          part.obj.position.copy(part.homePos);
          part.obj.quaternion.copy(part.homeQuat);
        }
      }
    }

    // 1. Greeting & hover responsiveness
    let greetingHeadZ = 0;
    let greetingHeadX = 0;
    let greetingHeadY = 0;
    if (!greetingDone) {
      greetingElapsed += safeDelta;
      const tiltProgress = (greetingElapsed - GREETING_DELAY) / GREETING_TILT_DURATION;
      if (tiltProgress > 0 && tiltProgress < 1) {
        const bell = Math.pow(Math.sin(tiltProgress * Math.PI), 1.35);
        const cursorFade = 1 - active * 0.45;
        greetingHeadZ = 0.078 * bell * cursorFade;
        greetingHeadX = -0.04 * bell * cursorFade;
        greetingHeadY = 0.046 * bell * cursorFade;
      } else if (tiltProgress >= 1) {
        greetingDone = true;
      }
    }

    const hoveredNow = state.isHovered && !state.isMobileIdle;
    hoverLevel = THREE.MathUtils.damp(hoverLevel, hoveredNow ? 1 : 0, 3.2, safeDelta);

    // 2. Smooth floating motion + subtle parallax + gentle mechanical breathing
    const floatY = Math.sin(elapsed * 0.92) * 0.042 + Math.sin(elapsed * 0.42) * 0.008;
    const floatX = Math.cos(elapsed * 0.52) * 0.01 + delayedCursorX * 0.032 * active;
    const breathWave = Math.sin(elapsed * 1.45);
    floatGroup.position.set(floatX, 0.1 + floatY - delayedCursorY * 0.02 * active, 0);

    if (!isAssemblingOrExploded) {
      bodyGroup.scale.set(
        1 + breathWave * 0.005,
        1 + breathWave * 0.007,
        1 + breathWave * 0.005
      );
    } else {
      bodyGroup.scale.setScalar(1);
    }

    contactShadow.scale.setScalar(1.0 - floatY * 0.42 - explodeBlend * 0.14);
    shadowMat.opacity = 0.68 - floatY * 0.55 - explodeBlend * 0.18;

    // 3. Curious idle head tilt & natural cursor tracking
    idleTiltCooldown -= safeDelta;
    if (
      greetingDone &&
      !isAssemblingOrExploded &&
      active < 0.25 &&
      idleTiltTimer <= 0 &&
      idleTiltCooldown <= 0
    ) {
      idleTiltDuration = 2.4 + Math.random() * 1.0;
      idleTiltTimer = idleTiltDuration;
      const dir = Math.random() < 0.5 ? -1 : 1;
      idleTiltTargetZ = dir * (0.045 + Math.random() * 0.022);
      idleTiltTargetY = -dir * (0.042 + Math.random() * 0.03);
      idleTiltCooldown = 5.0 + Math.random() * 4.5;
    }

    let tiltEnvelope = 0;
    if (idleTiltTimer > 0) {
      idleTiltTimer = Math.max(0, idleTiltTimer - safeDelta);
      tiltEnvelope = Math.sin((1 - idleTiltTimer / idleTiltDuration) * Math.PI);
    }

    currentIdleTiltZ = THREE.MathUtils.damp(
      currentIdleTiltZ,
      idleTiltTargetZ * tiltEnvelope,
      2.6,
      safeDelta
    );
    currentIdleTiltY = THREE.MathUtils.damp(
      currentIdleTiltY,
      idleTiltTargetY * tiltEnvelope,
      2.6,
      safeDelta
    );

    const idleHeadY = -0.05 + Math.sin(elapsed * 0.38) * 0.045 + currentIdleTiltY;
    const idleHeadX = -0.01 + Math.sin(elapsed * 0.3 + 0.7) * 0.022;
    const idleHeadZ = Math.sin(elapsed * 0.44) * 0.016 + currentIdleTiltZ;

    const idleBodyY = -0.025 + Math.sin(elapsed * 0.28) * 0.02;
    const idleBodyX = Math.sin(elapsed * 0.34) * 0.012;
    const idleBodyZ = Math.sin(elapsed * 0.38) * 0.008 + currentIdleTiltZ * 0.24;

    delayedCursorX = THREE.MathUtils.damp(delayedCursorX, normX, 3.8, safeDelta);
    delayedCursorY = THREE.MathUtils.damp(delayedCursorY, normY, 3.8, safeDelta);

    const articulationAttenuation = 1 - explodeBlend * 0.85;
    const targetHeadY =
      (THREE.MathUtils.lerp(idleHeadY, delayedCursorX * 0.36, active) + greetingHeadY) *
      articulationAttenuation;
    const targetHeadX =
      (THREE.MathUtils.lerp(idleHeadX, delayedCursorY * 0.18, active) + greetingHeadX) *
      articulationAttenuation;
    const targetHeadZ =
      (THREE.MathUtils.lerp(
        idleHeadZ,
        -delayedCursorX * 0.068 + Math.sin(elapsed * 0.65) * 0.008,
        active
      ) +
        greetingHeadZ) *
      articulationAttenuation;

    const targetBodyY =
      THREE.MathUtils.lerp(idleBodyY, delayedCursorX * 0.12, active) * articulationAttenuation;
    const targetBodyX =
      THREE.MathUtils.lerp(idleBodyX, delayedCursorY * 0.06, active) * articulationAttenuation;
    const targetBodyZ =
      (THREE.MathUtils.lerp(idleBodyZ, -delayedCursorX * 0.028, active) + greetingHeadZ * 0.18) *
      articulationAttenuation;

    headRotY = THREE.MathUtils.damp(headRotY, targetHeadY, 3.2, safeDelta);
    headRotX = THREE.MathUtils.damp(headRotX, targetHeadX, 3.2, safeDelta);
    headRotZ = THREE.MathUtils.damp(headRotZ, targetHeadZ, 2.7, safeDelta);
    headPivot.rotation.set(headRotX, headRotY, headRotZ);

    neckRotX = THREE.MathUtils.damp(neckRotX, targetHeadX * 0.2, 2.4, safeDelta);
    neckRotY = THREE.MathUtils.damp(neckRotY, targetHeadY * 0.2, 2.4, safeDelta);
    neckRotZ = THREE.MathUtils.damp(neckRotZ, targetHeadZ * 0.24, 2.4, safeDelta);
    neckGroup.rotation.set(neckRotX, neckRotY, neckRotZ);

    bodyRotY = THREE.MathUtils.damp(bodyRotY, targetBodyY, 1.8, safeDelta);
    bodyRotX = THREE.MathUtils.damp(bodyRotX, targetBodyX, 1.8, safeDelta);
    bodyRotZ = THREE.MathUtils.damp(bodyRotZ, targetBodyZ, 1.8, safeDelta);
    bodyGroup.rotation.set(bodyRotX, bodyRotY, bodyRotZ);

    if (antennaGroup && !isAssemblingOrExploded) {
      antennaGroup.rotation.z = THREE.MathUtils.damp(
        antennaGroup.rotation.z,
        -targetHeadY * 0.2 + Math.sin(elapsed * 1.45) * 0.025,
        2.8,
        safeDelta
      );
      antennaGroup.rotation.x = THREE.MathUtils.damp(
        antennaGroup.rotation.x,
        -targetHeadX * 0.14 + Math.cos(elapsed * 1.15) * 0.018,
        2.8,
        safeDelta
      );
    }

    // 4. Expressive Eye Gaze + Subtle Idle Micro-Glances + Iris Parallax
    glanceCooldown -= safeDelta;
    if (glanceCooldown <= 0) {
      glanceCooldown = 1.8 + Math.random() * 2.8;
      glanceTargetX = (Math.random() - 0.5) * 0.032;
      glanceTargetY = (Math.random() - 0.5) * 0.018;
    }
    currentGlanceX = THREE.MathUtils.damp(currentGlanceX, glanceTargetX, 3.4, safeDelta);
    currentGlanceY = THREE.MathUtils.damp(currentGlanceY, glanceTargetY, 3.4, safeDelta);

    const targetGazeX = THREE.MathUtils.lerp(currentGlanceX, delayedCursorX * 0.056, active);
    const targetGazeY = THREE.MathUtils.lerp(currentGlanceY, -delayedCursorY * 0.034, active);
    gazeX = THREE.MathUtils.damp(gazeX, targetGazeX, 4.6, safeDelta);
    gazeY = THREE.MathUtils.damp(gazeY, targetGazeY, 4.6, safeDelta);

    if (!isAssemblingOrExploded) {
      faceGazeGroup.position.set(
        eyesHomePos.x + THREE.MathUtils.clamp(gazeX, -0.06, 0.06),
        eyesHomePos.y + THREE.MathUtils.clamp(gazeY, -0.034, 0.034),
        eyesHomePos.z
      );
    }

    const eyeYaw = THREE.MathUtils.clamp(gazeX * 2.4, -0.16, 0.16);
    const eyePitch = THREE.MathUtils.clamp(-gazeY * 2.2, -0.12, 0.12);
    leftEyePivot.rotation.set(eyePitch, eyeYaw, 0);
    rightEyePivot.rotation.set(eyePitch, eyeYaw, 0);

    // Subtle internal iris & glint parallax within each eye
    const irisOffsetX = THREE.MathUtils.clamp(gazeX * 0.28, -0.016, 0.016);
    const irisOffsetY = THREE.MathUtils.clamp(gazeY * 0.28, -0.014, 0.014);
    if (leftIris) leftIris.position.set(irisOffsetX, irisOffsetY, 0.018);
    if (rightIris) rightIris.position.set(irisOffsetX, irisOffsetY, 0.018);
    if (leftGlint) leftGlint.position.set(0.018 + irisOffsetX * 0.7, 0.042 + irisOffsetY * 0.7, 0.026);
    if (rightGlint) rightGlint.position.set(0.018 + irisOffsetX * 0.7, 0.042 + irisOffsetY * 0.7, 0.026);

    eyeFocusScale = THREE.MathUtils.damp(
      eyeFocusScale,
      1.0 + proximity * 0.045 + hoverLevel * 0.035,
      3.8,
      safeDelta
    );
    eyeCant = THREE.MathUtils.damp(
      eyeCant,
      0.045 + proximity * 0.02 + hoverLevel * 0.016,
      3.8,
      safeDelta
    );
    if (leftEye !== leftEyePivot) leftEye.rotation.z = eyeCant;
    if (rightEye !== rightEyePivot) rightEye.rotation.z = -eyeCant;

    // 5. Realistic Synchronized Eyelid Blinking (Upper & Lower Eyelid Shutters)
    if (blinkElapsed < 0) {
      blinkCooldown -= safeDelta;
      if (blinkCooldown <= 0) {
        blinkElapsed = 0;
        blinkDuration = 0.165;
        if (pendingDoubleBlink) {
          pendingDoubleBlink = false;
          blinkCooldown = nextBlinkInterval();
        } else if (Math.random() < 0.28) {
          pendingDoubleBlink = true;
          blinkCooldown = 0.18;
        } else {
          blinkCooldown = nextBlinkInterval();
        }
      }
    }

    let blinkAmount = 0;
    if (blinkElapsed >= 0) {
      blinkElapsed += safeDelta;
      if (blinkElapsed >= blinkDuration) {
        blinkElapsed = -1;
      } else {
        // Smooth ease-in-out eyelid close and open bell curve
        const t = blinkElapsed / blinkDuration;
        blinkAmount = Math.pow(Math.sin(t * Math.PI), 0.78);
      }
    }

    applyEyelids(blinkAmount, hoverLevel);

    leftEyePivot.scale.set(1 + proximity * 0.02, eyeFocusScale, 1);
    rightEyePivot.scale.set(1 + proximity * 0.02, eyeFocusScale, 1);

    // 6. Subtle luminous lime-green breathing glow
    const breath = Math.sin(elapsed * 1.5);
    if (limeGlowMat) {
      limeGlowMat.emissiveIntensity =
        1.68 + breath * 0.12 + proximity * 0.18 + hoverLevel * 0.16;
    }
    if (limeIrisMat) {
      limeIrisMat.emissiveIntensity = 1.98 + breath * 0.15 + hoverLevel * 0.2;
    }
    if (badgeCore && !isAssemblingOrExploded) {
      badgeCore.scale.setScalar(1 + breath * 0.035);
    }
    eyeHaloMat.opacity = (0.62 + proximity * 0.12 + hoverLevel * 0.1) * (1 - blinkAmount * 0.85);
    hoverPointLight.intensity = 0.72 + breath * 0.1;
    faceGlowLight.intensity = (0.85 + proximity * 0.16 + hoverLevel * 0.15) * (1 - blinkAmount * 0.75);

    // 7. Gentle Sympathetic Arm Sway
    if (!isAssemblingOrExploded) {
      const armCounterBalance = THREE.MathUtils.lerp(0, delayedCursorX * 0.04, active);
      if (leftArmPivot) {
        leftArmPivot.rotation.z = THREE.MathUtils.damp(
          leftArmPivot.rotation.z,
          0.14 + Math.sin(elapsed * 1.05) * 0.03 + armCounterBalance,
          2.8,
          safeDelta
        );
        leftArmPivot.rotation.x = THREE.MathUtils.damp(
          leftArmPivot.rotation.x,
          Math.cos(elapsed * 0.88) * 0.032 - targetBodyX * 0.35,
          2.8,
          safeDelta
        );
      }

      if (rightArmPivot) {
        rightArmPivot.rotation.z = THREE.MathUtils.damp(
          rightArmPivot.rotation.z,
          -0.14 - Math.sin(elapsed * 1.05) * 0.03 + armCounterBalance,
          2.8,
          safeDelta
        );
        rightArmPivot.rotation.x = THREE.MathUtils.damp(
          rightArmPivot.rotation.x,
          -Math.cos(elapsed * 0.88) * 0.032 - targetBodyX * 0.35,
          2.8,
          safeDelta
        );
      }
    }
  }

  function dispose() {
    disposables.forEach((d) => {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    });
  }

  return {
    group: root,
    getRaycastTargets: () => raycastTargets,
    isExploded,
    update,
    triggerReaction,
    dispose,
  };
}
