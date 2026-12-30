import * as THREE from 'three';

export interface RobotMascotController {
  group: THREE.Group;
  update: (delta: number, elapsed: number, pointer: { x: number; y: number }) => void;
  triggerReaction: () => void;
  dispose: () => void;
}

export function createRobotMascot(): RobotMascotController {
  const root = new THREE.Group();
  root.name = 'InfraX_Mascot_Root';

  // Float group holds the entire body above the shadow
  const floatGroup = new THREE.Group();
  floatGroup.position.y = 1.35;
  root.add(floatGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // -------------------------------------------------------------
  // Materials Library (Strict InfraX: Black, White, #AEDD00 Lime)
  // -------------------------------------------------------------
  const blackMetalMat = new THREE.MeshStandardMaterial({
    color: 0x101114,
    metalness: 0.85,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });
  disposables.push(blackMetalMat);

  const darkTitaniumMat = new THREE.MeshStandardMaterial({
    color: 0x1f2125,
    metalness: 0.9,
    roughness: 0.35,
    envMapIntensity: 1.2,
  });
  disposables.push(darkTitaniumMat);

  const whiteCeramicMat = new THREE.MeshStandardMaterial({
    color: 0xf5f7fa,
    metalness: 0.15,
    roughness: 0.18,
    envMapIntensity: 1.0,
  });
  disposables.push(whiteCeramicMat);

  const limeAccentMat = new THREE.MeshStandardMaterial({
    color: 0xaedd00,
    metalness: 0.4,
    roughness: 0.25,
    emissive: 0xaedd00,
    emissiveIntensity: 0.35,
  });
  disposables.push(limeAccentMat);

  const glowingLimeMat = new THREE.MeshBasicMaterial({
    color: 0xaedd00,
  });
  disposables.push(glowingLimeMat);

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x07090c,
    metalness: 0.95,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    reflectivity: 0.9,
    envMapIntensity: 1.8,
  });
  disposables.push(visorMat);

  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: 0xaedd00,
    emissive: 0xaedd00,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  disposables.push(coreGlowMat);

  // -------------------------------------------------------------
  // 1. Torso & Pelvis
  // -------------------------------------------------------------
  const torsoGroup = new THREE.Group();
  floatGroup.add(torsoGroup);

  // Main chest core
  const chestGeo = new THREE.BoxGeometry(0.72, 0.65, 0.44);
  disposables.push(chestGeo);
  const chestMesh = new THREE.Mesh(chestGeo, blackMetalMat);
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  torsoGroup.add(chestMesh);

  // White front ceramic breastplate
  const plateGeo = new THREE.BoxGeometry(0.64, 0.42, 0.1);
  disposables.push(plateGeo);
  const breastplate = new THREE.Mesh(plateGeo, whiteCeramicMat);
  breastplate.position.set(0, 0.08, 0.21);
  torsoGroup.add(breastplate);

  // Reactor core (glowing lime center)
  const coreOuterGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 6);
  coreOuterGeo.rotateX(Math.PI / 2);
  disposables.push(coreOuterGeo);
  const coreOuter = new THREE.Mesh(coreOuterGeo, darkTitaniumMat);
  coreOuter.position.set(0, 0.08, 0.27);
  torsoGroup.add(coreOuter);

  const coreInnerGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.09, 6);
  coreInnerGeo.rotateX(Math.PI / 2);
  disposables.push(coreInnerGeo);
  const coreInner = new THREE.Mesh(coreInnerGeo, coreGlowMat);
  coreInner.position.set(0, 0.08, 0.28);
  torsoGroup.add(coreInner);

  // Neon lime conduit stripes on chest
  const stripeGeo = new THREE.BoxGeometry(0.56, 0.03, 0.04);
  disposables.push(stripeGeo);
  const topStripe = new THREE.Mesh(stripeGeo, limeAccentMat);
  topStripe.position.set(0, 0.24, 0.23);
  torsoGroup.add(topStripe);

  const bottomStripe = new THREE.Mesh(stripeGeo, limeAccentMat);
  bottomStripe.position.set(0, -0.06, 0.23);
  torsoGroup.add(bottomStripe);

  // Abdomen vertebrae (hydraulic segmented midsection)
  const abGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.26, 16);
  disposables.push(abGeo);
  const abdomen = new THREE.Mesh(abGeo, darkTitaniumMat);
  abdomen.position.set(0, -0.42, 0);
  torsoGroup.add(abdomen);

  // Pelvis / Belt
  const pelvisGeo = new THREE.BoxGeometry(0.58, 0.22, 0.38);
  disposables.push(pelvisGeo);
  const pelvis = new THREE.Mesh(pelvisGeo, blackMetalMat);
  pelvis.position.set(0, -0.62, 0);
  torsoGroup.add(pelvis);

  // Lime belt buckle emblem
  const buckleGeo = new THREE.BoxGeometry(0.14, 0.08, 0.06);
  disposables.push(buckleGeo);
  const buckle = new THREE.Mesh(buckleGeo, limeAccentMat);
  buckle.position.set(0, -0.62, 0.2);
  torsoGroup.add(buckle);

  // -------------------------------------------------------------
  // 2. Head, Visor, Gaming Headset & Glowing Eyes
  // -------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);
  torsoGroup.add(headGroup);

  // Neck joint
  const neckGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.15, 16);
  disposables.push(neckGeo);
  const neck = new THREE.Mesh(neckGeo, darkTitaniumMat);
  neck.position.set(0, -0.15, 0);
  headGroup.add(neck);

  // Main helmet shell
  const helmetGeo = new THREE.SphereGeometry(0.44, 32, 24);
  helmetGeo.scale(1.08, 0.98, 1.04);
  disposables.push(helmetGeo);
  const helmet = new THREE.Mesh(helmetGeo, whiteCeramicMat);
  helmet.castShadow = true;
  headGroup.add(helmet);

  // Helmet top black crest
  const crestGeo = new THREE.BoxGeometry(0.16, 0.1, 0.72);
  disposables.push(crestGeo);
  const crest = new THREE.Mesh(crestGeo, blackMetalMat);
  crest.position.set(0, 0.38, 0.02);
  headGroup.add(crest);

  // Glossy curved dark visor
  const visorGeo = new THREE.SphereGeometry(0.442, 32, 24, -Math.PI / 2.4, Math.PI / 1.2, Math.PI / 4.8, Math.PI / 1.8);
  disposables.push(visorGeo);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  headGroup.add(visor);

  // Expressive Glowing Lime Eyes (left & right friendly digital shapes)
  const eyeLeftGeo = new THREE.CapsuleGeometry(0.045, 0.07, 8, 16);
  eyeLeftGeo.rotateZ(Math.PI / 14);
  disposables.push(eyeLeftGeo);
  const eyeLeft = new THREE.Mesh(eyeLeftGeo, glowingLimeMat);
  eyeLeft.position.set(-0.15, 0.04, 0.41);
  headGroup.add(eyeLeft);

  const eyeRightGeo = new THREE.CapsuleGeometry(0.045, 0.07, 8, 16);
  eyeRightGeo.rotateZ(-Math.PI / 14);
  disposables.push(eyeRightGeo);
  const eyeRight = new THREE.Mesh(eyeRightGeo, glowingLimeMat);
  eyeRight.position.set(0.15, 0.04, 0.41);
  headGroup.add(eyeRight);

  // Digital smile line (small glowing lime arc)
  const smileCurve = new THREE.EllipseCurve(0, 0, 0.09, 0.04, Math.PI * 1.1, Math.PI * 1.9, false, 0);
  const smilePoints = smileCurve.getPoints(24);
  const smileGeo = new THREE.BufferGeometry().setFromPoints(smilePoints.map((p) => new THREE.Vector3(p.x, p.y, 0)));
  disposables.push(smileGeo);
  const smileLineMat = new THREE.LineBasicMaterial({ color: 0xaedd00, linewidth: 3 });
  disposables.push(smileLineMat);
  const smileLine = new THREE.Line(smileGeo, smileLineMat);
  smileLine.position.set(0, -0.1, 0.42);
  headGroup.add(smileLine);

  // Gaming Headphones / Communication Audio Rig
  // Headband arch
  const headbandCurve = new THREE.EllipseCurve(0, 0, 0.52, 0.54, 0, Math.PI, false, 0);
  const headbandPoints = headbandCurve.getPoints(32);
  const headbandPath = new THREE.CatmullRomCurve3(headbandPoints.map((p) => new THREE.Vector3(p.x, p.y, 0)));
  const headbandGeo = new THREE.TubeGeometry(headbandPath, 32, 0.035, 12, false);
  disposables.push(headbandGeo);
  const headband = new THREE.Mesh(headbandGeo, blackMetalMat);
  headband.position.set(0, 0.02, 0);
  headGroup.add(headband);

  // Left & Right Earcups
  const earcupGeo = new THREE.CylinderGeometry(0.16, 0.17, 0.12, 32);
  earcupGeo.rotateZ(Math.PI / 2);
  disposables.push(earcupGeo);

  const earcupRingGeo = new THREE.TorusGeometry(0.14, 0.02, 16, 32);
  earcupRingGeo.rotateY(Math.PI / 2);
  disposables.push(earcupRingGeo);

  // Left earcup
  const leftEarcup = new THREE.Mesh(earcupGeo, blackMetalMat);
  leftEarcup.position.set(-0.52, 0.02, 0);
  headGroup.add(leftEarcup);

  const leftRing = new THREE.Mesh(earcupRingGeo, limeAccentMat);
  leftRing.position.set(-0.585, 0.02, 0);
  headGroup.add(leftRing);

  // Right earcup
  const rightEarcup = new THREE.Mesh(earcupGeo, blackMetalMat);
  rightEarcup.position.set(0.52, 0.02, 0);
  headGroup.add(rightEarcup);

  const rightRing = new THREE.Mesh(earcupRingGeo, limeAccentMat);
  rightRing.position.set(0.585, 0.02, 0);
  headGroup.add(rightRing);

  // Communication boom mic extending from left earcup
  const micArmGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.32, 12);
  micArmGeo.rotateZ(-Math.PI / 3);
  disposables.push(micArmGeo);
  const micArm = new THREE.Mesh(micArmGeo, darkTitaniumMat);
  micArm.position.set(-0.42, -0.1, 0.22);
  headGroup.add(micArm);

  const micTipGeo = new THREE.SphereGeometry(0.032, 16, 16);
  disposables.push(micTipGeo);
  const micTip = new THREE.Mesh(micTipGeo, limeAccentMat);
  micTip.position.set(-0.28, -0.18, 0.38);
  headGroup.add(micTip);

  // -------------------------------------------------------------
  // 3. Articulated Arms (Left & Right)
  // -------------------------------------------------------------
  // Left Arm Group (pivots at shoulder)
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.48, 0.22, 0);
  torsoGroup.add(leftArmGroup);

  // Left Shoulder Pauldron
  const pauldronGeo = new THREE.SphereGeometry(0.17, 24, 20);
  pauldronGeo.scale(1.1, 1.2, 1.0);
  disposables.push(pauldronGeo);
  const leftPauldron = new THREE.Mesh(pauldronGeo, whiteCeramicMat);
  leftArmGroup.add(leftPauldron);

  const leftBicepGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.32, 16);
  disposables.push(leftBicepGeo);
  const leftBicep = new THREE.Mesh(leftBicepGeo, blackMetalMat);
  leftBicep.position.set(0, -0.22, 0);
  leftArmGroup.add(leftBicep);

  // Left Forearm & Hand
  const leftForearmGroup = new THREE.Group();
  leftForearmGroup.position.set(0, -0.38, 0);
  leftArmGroup.add(leftForearmGroup);

  const leftForearmGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.34, 16);
  disposables.push(leftForearmGeo);
  const leftForearm = new THREE.Mesh(leftForearmGeo, darkTitaniumMat);
  leftForearm.position.set(0, -0.16, 0);
  leftForearmGroup.add(leftForearm);

  const gauntletGeo = new THREE.BoxGeometry(0.14, 0.26, 0.12);
  disposables.push(gauntletGeo);
  const leftGauntlet = new THREE.Mesh(gauntletGeo, whiteCeramicMat);
  leftGauntlet.position.set(-0.02, -0.15, 0.03);
  leftForearmGroup.add(leftGauntlet);

  const leftHandGeo = new THREE.BoxGeometry(0.12, 0.14, 0.08);
  disposables.push(leftHandGeo);
  const leftHand = new THREE.Mesh(leftHandGeo, blackMetalMat);
  leftHand.position.set(0, -0.38, 0);
  leftForearmGroup.add(leftHand);

  // Right Arm Group (interactive waving / posing)
  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.48, 0.22, 0);
  torsoGroup.add(rightArmGroup);

  const rightPauldron = new THREE.Mesh(pauldronGeo, whiteCeramicMat);
  rightArmGroup.add(rightPauldron);

  const rightBicep = new THREE.Mesh(leftBicepGeo, blackMetalMat);
  rightBicep.position.set(0, -0.22, 0);
  rightArmGroup.add(rightBicep);

  const rightForearmGroup = new THREE.Group();
  rightForearmGroup.position.set(0, -0.38, 0);
  rightArmGroup.add(rightForearmGroup);

  const rightForearm = new THREE.Mesh(leftForearmGeo, darkTitaniumMat);
  rightForearm.position.set(0, -0.16, 0);
  rightForearmGroup.add(rightForearm);

  const rightGauntlet = new THREE.Mesh(gauntletGeo, whiteCeramicMat);
  rightGauntlet.position.set(0.02, -0.15, 0.03);
  rightForearmGroup.add(rightGauntlet);

  const rightHand = new THREE.Mesh(leftHandGeo, blackMetalMat);
  rightHand.position.set(0, -0.38, 0);
  rightForearmGroup.add(rightHand);

  // -------------------------------------------------------------
  // 4. Legs & Magnetic Jet Boots
  // -------------------------------------------------------------
  function createLeg(isRight: boolean) {
    const legGroup = new THREE.Group();
    const sideSign = isRight ? 1 : -1;
    legGroup.position.set(sideSign * 0.2, -0.72, 0);

    // Hip joint
    const hipGeo = new THREE.SphereGeometry(0.09, 16, 16);
    disposables.push(hipGeo);
    const hip = new THREE.Mesh(hipGeo, darkTitaniumMat);
    legGroup.add(hip);

    // Thigh
    const thighGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.38, 16);
    disposables.push(thighGeo);
    const thigh = new THREE.Mesh(thighGeo, blackMetalMat);
    thigh.position.set(0, -0.22, 0);
    legGroup.add(thigh);

    // White thigh armor plate
    const thighArmorGeo = new THREE.BoxGeometry(0.14, 0.28, 0.07);
    disposables.push(thighArmorGeo);
    const thighArmor = new THREE.Mesh(thighArmorGeo, whiteCeramicMat);
    thighArmor.position.set(0, -0.21, 0.08);
    legGroup.add(thighArmor);

    // Knee
    const kneeGeo = new THREE.SphereGeometry(0.1, 16, 16);
    disposables.push(kneeGeo);
    const knee = new THREE.Mesh(kneeGeo, darkTitaniumMat);
    knee.position.set(0, -0.44, 0.02);
    legGroup.add(knee);

    const kneeCapGeo = new THREE.BoxGeometry(0.12, 0.09, 0.06);
    disposables.push(kneeCapGeo);
    const kneeCap = new THREE.Mesh(kneeCapGeo, limeAccentMat);
    kneeCap.position.set(0, -0.44, 0.1);
    legGroup.add(kneeCap);

    // Shin / Lower Leg
    const shinGeo = new THREE.CylinderGeometry(0.1, 0.09, 0.38, 16);
    disposables.push(shinGeo);
    const shin = new THREE.Mesh(shinGeo, blackMetalMat);
    shin.position.set(0, -0.66, 0);
    legGroup.add(shin);

    // Rear Thruster Nozzle
    const nozzleGeo = new THREE.ConeGeometry(0.06, 0.12, 16);
    nozzleGeo.rotateX(-Math.PI / 2);
    disposables.push(nozzleGeo);
    const nozzle = new THREE.Mesh(nozzleGeo, limeAccentMat);
    nozzle.position.set(0, -0.7, -0.12);
    legGroup.add(nozzle);

    // Boot / Foot
    const bootGeo = new THREE.BoxGeometry(0.16, 0.12, 0.34);
    disposables.push(bootGeo);
    const boot = new THREE.Mesh(bootGeo, whiteCeramicMat);
    boot.position.set(0, -0.88, 0.05);
    legGroup.add(boot);

    const soleGeo = new THREE.BoxGeometry(0.17, 0.04, 0.36);
    disposables.push(soleGeo);
    const sole = new THREE.Mesh(soleGeo, blackMetalMat);
    sole.position.set(0, -0.95, 0.05);
    legGroup.add(sole);

    const soleLightGeo = new THREE.BoxGeometry(0.15, 0.02, 0.28);
    disposables.push(soleLightGeo);
    const soleLight = new THREE.Mesh(soleLightGeo, limeAccentMat);
    soleLight.position.set(0, -0.95, 0.05);
    legGroup.add(soleLight);

    return legGroup;
  }

  const leftLeg = createLeg(false);
  torsoGroup.add(leftLeg);

  const rightLeg = createLeg(true);
  torsoGroup.add(rightLeg);

  // -------------------------------------------------------------
  // 5. Contact Shadow Disk (Grounding)
  // -------------------------------------------------------------
  // Procedural soft circular shadow canvas
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d');
  if (sCtx) {
    const gradient = sCtx.createRadialGradient(64, 64, 8, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
    gradient.addColorStop(0.4, 'rgba(0, 0, 0, 0.4)');
    gradient.addColorStop(0.8, 'rgba(174, 221, 0, 0.08)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = gradient;
    sCtx.fillRect(0, 0, 128, 128);
  }
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  shadowTexture.colorSpace = THREE.SRGBColorSpace;
  disposables.push(shadowTexture);

  const shadowGeo = new THREE.PlaneGeometry(1.6, 1.6);
  shadowGeo.rotateX(-Math.PI / 2);
  disposables.push(shadowGeo);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });
  disposables.push(shadowMat);

  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // -------------------------------------------------------------
  // Animation State & Wave Reaction
  // -------------------------------------------------------------
  let waveTimer = 0;

  function triggerReaction() {
    waveTimer = 2.0; // 2 seconds wave animation
  }

  function update(delta: number, elapsed: number, pointer: { x: number; y: number }) {
    // 1. Hovering floating idle motion (vertical & subtle roll)
    const hoverOffset = Math.sin(elapsed * 1.8) * 0.07;
    floatGroup.position.y = 1.35 + hoverOffset;
    contactShadow.scale.setScalar(1.0 - hoverOffset * 0.4);

    // 2. Breathing eye & core pulsation
    const pulse = 1.6 + Math.sin(elapsed * 3.2) * 0.7;
    coreGlowMat.emissiveIntensity = pulse;
    limeAccentMat.emissiveIntensity = 0.25 + Math.sin(elapsed * 2.0) * 0.15;

    // 3. Head & Eyes mouse tracking with exponential damping
    const targetHeadX = -pointer.y * 0.35;
    const targetHeadY = pointer.x * 0.55;
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadX, 6, delta);
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 6, delta);

    // Torso follows slightly
    torsoGroup.rotation.y = THREE.MathUtils.damp(torsoGroup.rotation.y, pointer.x * 0.2, 4, delta);
    torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, -pointer.y * 0.1, 4, delta);

    // 4. Arms Idle Motion / Wave Reaction
    if (waveTimer > 0) {
      waveTimer -= delta;
      // Raising right hand to wave
      rightArmGroup.rotation.x = THREE.MathUtils.damp(rightArmGroup.rotation.x, 0.4, 8, delta);
      rightArmGroup.rotation.z = THREE.MathUtils.damp(rightArmGroup.rotation.z, 2.2, 8, delta);
      rightForearmGroup.rotation.z = Math.sin(elapsed * 12) * 0.35;
    } else {
      // Natural idle hover sway
      leftArmGroup.rotation.z = -0.15 + Math.sin(elapsed * 1.8) * 0.04;
      leftArmGroup.rotation.x = Math.sin(elapsed * 1.4) * 0.05;
      rightArmGroup.rotation.z = 0.15 - Math.sin(elapsed * 1.8) * 0.04;
      rightArmGroup.rotation.x = -Math.sin(elapsed * 1.4) * 0.05;
      rightForearmGroup.rotation.z = THREE.MathUtils.damp(rightForearmGroup.rotation.z, 0, 6, delta);
    }

    // Legs subtle stabilization sway
    leftLeg.rotation.x = Math.sin(elapsed * 1.8) * 0.03;
    rightLeg.rotation.x = -Math.sin(elapsed * 1.8) * 0.03;
  }

  function dispose() {
    disposables.forEach((item) => {
      try {
        item.dispose();
      } catch {
        // ignore
      }
    });
  }

  return {
    group: root,
    update,
    triggerReaction,
    dispose,
  };
}
