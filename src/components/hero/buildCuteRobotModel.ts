import * as THREE from 'three';

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);

  return shape;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    let seed = 2027;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 950; i++) {
      const y = rand() * size;
      const x = rand() * size;
      const len = 24 + rand() * 92;
      const shade = Math.floor(108 + rand() * 42);
      ctx.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, 0.2)`;
      ctx.lineWidth = 0.6 + rand() * 0.85;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function tagExplodable(
  obj: THREE.Object3D,
  dir: [number, number, number],
  dist: number,
  spin: [number, number, number]
) {
  obj.userData.explodable = true;
  obj.userData.explodeDir = new THREE.Vector3(...dir).normalize();
  obj.userData.explodeDist = dist;
  obj.userData.explodeSpin = new THREE.Vector3(...spin);
}

/**
 * Builds a sleek, futuristic metallic silver and graphite-grey 3D robot character
 * with detailed mechanical joints, beveled armor panels, expressive illuminated
 * digital eyes with actual upper/lower eyelid meshes, subtle lime-green (#AEDD00)
 * accents, and cleanly tagged modular sub-assemblies for click-to-explode assembly.
 */
export function buildCuteRobotScene(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'InfraX_Hero_Robot';

  const floatGroup = new THREE.Group();
  floatGroup.name = 'FloatGroup';
  floatGroup.position.set(0, 0.1, 0);
  root.add(floatGroup);

  const brushedTex = createBrushedMetalTexture();
  root.userData.extraTexture = brushedTex;

  // ---------------------------------------------------------------------------
  // PBR Materials (Brushed Silver, Polished Chrome, Graphite Grey, Visor, Lime)
  // ---------------------------------------------------------------------------
  const metallicSilverMat = new THREE.MeshPhysicalMaterial({
    name: 'MetallicSilver',
    color: 0xd6dce4,
    metalness: 0.92,
    roughness: 0.18,
    roughnessMap: brushedTex,
    bumpMap: brushedTex,
    bumpScale: 0.0018,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.65,
  });

  const polishedChromeMat = new THREE.MeshPhysicalMaterial({
    name: 'PolishedChrome',
    color: 0xedf1f6,
    metalness: 0.98,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.8,
  });

  const graphiteGreyMat = new THREE.MeshPhysicalMaterial({
    name: 'GraphiteGrey',
    color: 0x353a43,
    metalness: 0.88,
    roughness: 0.25,
    roughnessMap: brushedTex,
    bumpMap: brushedTex,
    bumpScale: 0.0024,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.5,
  });

  const obsidianMetalMat = new THREE.MeshPhysicalMaterial({
    name: 'ObsidianMetal',
    color: 0x16191e,
    metalness: 0.84,
    roughness: 0.3,
    clearcoat: 0.5,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.35,
  });

  const mirrorVisorMat = new THREE.MeshPhysicalMaterial({
    name: 'MirrorVisor',
    color: 0x05070a,
    metalness: 0.16,
    roughness: 0.035,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 1.0,
    envMapIntensity: 2.0,
  });

  const eyelidMat = new THREE.MeshStandardMaterial({
    name: 'EyelidShutter',
    color: 0x05070a,
    metalness: 0.2,
    roughness: 0.35,
  });

  const limeGlowMat = new THREE.MeshStandardMaterial({
    name: 'LimeGlow',
    color: 0xd2fa48,
    emissive: 0xaedd00,
    emissiveIntensity: 1.7,
    roughness: 0.18,
    metalness: 0.06,
  });

  const limeIrisMat = new THREE.MeshStandardMaterial({
    name: 'LimeIris',
    color: 0xf4ffd1,
    emissive: 0xc9f536,
    emissiveIntensity: 2.1,
    roughness: 0.12,
    metalness: 0.02,
  });

  const limeTrimMat = new THREE.MeshStandardMaterial({
    name: 'LimeTrim',
    color: 0xaedd00,
    emissive: 0xaedd00,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.42,
  });

  const eyeGlintMat = new THREE.MeshStandardMaterial({
    name: 'EyeGlint',
    color: 0xffffff,
    emissive: 0xf5ffe0,
    emissiveIntensity: 1.4,
    roughness: 0.1,
    metalness: 0.0,
  });

  // ---------------------------------------------------------------------------
  // Body (Sculpted Silver Torso + Graphite Armor + Dorsal Core + Hover Base)
  // ---------------------------------------------------------------------------
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'Body';
  bodyGroup.position.set(0, -0.34, 0);
  floatGroup.add(bodyGroup);

  const torsoProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.47),
    new THREE.Vector2(0.14, -0.46),
    new THREE.Vector2(0.25, -0.39),
    new THREE.Vector2(0.35, -0.22),
    new THREE.Vector2(0.4, 0.0),
    new THREE.Vector2(0.38, 0.19),
    new THREE.Vector2(0.32, 0.34),
    new THREE.Vector2(0.21, 0.41),
    new THREE.Vector2(0.0, 0.43),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 44);
  torsoGeo.scale(1.06, 1.0, 0.9);
  const torsoMesh = new THREE.Mesh(torsoGeo, metallicSilverMat);
  torsoMesh.name = 'TorsoShell';
  tagExplodable(torsoMesh, [0, -0.15, -0.25], 0.24, [0.3, 0.4, 0.2]);
  bodyGroup.add(torsoMesh);

  // Contoured graphite chest armor plate
  const chestPlateShape = createRoundedRectShape(0.46, 0.34, 0.13);
  const chestPlateGeo = new THREE.ExtrudeGeometry(chestPlateShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 5,
    bevelSize: 0.032,
    bevelThickness: 0.032,
    curveSegments: 16,
  });
  chestPlateGeo.center();
  const chestArmor = new THREE.Mesh(chestPlateGeo, graphiteGreyMat);
  chestArmor.name = 'ChestArmor';
  chestArmor.position.set(0, 0.09, 0.28);
  tagExplodable(chestArmor, [0, 0.08, 1.0], 0.56, [0.6, -0.3, 0.2]);
  bodyGroup.add(chestArmor);

  const collarGeo = new THREE.CylinderGeometry(0.26, 0.35, 0.13, 36);
  collarGeo.scale(1.06, 1.0, 0.9);
  const collarMesh = new THREE.Mesh(collarGeo, obsidianMetalMat);
  collarMesh.name = 'CollarPlate';
  collarMesh.position.set(0, 0.32, 0);
  tagExplodable(collarMesh, [0, 0.9, 0.1], 0.38, [0.2, 0.7, -0.2]);
  bodyGroup.add(collarMesh);

  const waistRingGeo = new THREE.TorusGeometry(0.355, 0.018, 14, 44);
  waistRingGeo.rotateX(Math.PI / 2);
  waistRingGeo.scale(1.06, 1.0, 0.9);
  const waistRing = new THREE.Mesh(waistRingGeo, polishedChromeMat);
  waistRing.name = 'WaistRing';
  waistRing.position.set(0, -0.16, 0);
  tagExplodable(waistRing, [0, -0.75, 0.2], 0.36, [0.4, 0.3, 0.6]);
  bodyGroup.add(waistRing);

  // Dorsal power pack on back for 360-degree silhouette depth
  const backPackShape = createRoundedRectShape(0.34, 0.38, 0.1);
  const backPackGeo = new THREE.ExtrudeGeometry(backPackShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    curveSegments: 14,
  });
  backPackGeo.center();
  const backPack = new THREE.Mesh(backPackGeo, graphiteGreyMat);
  backPack.name = 'BackPack';
  backPack.position.set(0, 0.08, -0.32);
  tagExplodable(backPack, [0, 0.15, -1.0], 0.54, [-0.5, 0.4, -0.3]);
  bodyGroup.add(backPack);

  const badgeBezelGeo = new THREE.CylinderGeometry(0.11, 0.118, 0.044, 32);
  badgeBezelGeo.rotateX(Math.PI / 2);
  const badgeBezel = new THREE.Mesh(badgeBezelGeo, obsidianMetalMat);
  badgeBezel.name = 'ChestBadgeBezel';
  badgeBezel.position.set(0, 0.08, 0.348);
  tagExplodable(badgeBezel, [0, 0.1, 1.0], 0.72, [0.4, 0.8, 0.5]);
  bodyGroup.add(badgeBezel);

  const badgeRingGeo = new THREE.TorusGeometry(0.072, 0.013, 12, 32);
  const badgeRing = new THREE.Mesh(badgeRingGeo, limeGlowMat);
  badgeRing.name = 'ChestBadgeRing';
  badgeRing.position.set(0, 0.08, 0.372);
  tagExplodable(badgeRing, [0, 0.14, 1.0], 0.86, [-0.3, 0.6, 0.9]);
  bodyGroup.add(badgeRing);

  const badgeCoreGeo = new THREE.OctahedronGeometry(0.036, 1);
  badgeCoreGeo.scale(1, 1, 0.55);
  const badgeCore = new THREE.Mesh(badgeCoreGeo, limeTrimMat);
  badgeCore.name = 'BadgeCore';
  badgeCore.position.set(0, 0.08, 0.374);
  tagExplodable(badgeCore, [0, 0.05, 1.0], 0.98, [0.9, 1.1, 0.4]);
  bodyGroup.add(badgeCore);

  const thrusterCupGeo = new THREE.CylinderGeometry(0.23, 0.145, 0.14, 32);
  thrusterCupGeo.scale(1.04, 1.0, 0.9);
  const thrusterCup = new THREE.Mesh(thrusterCupGeo, obsidianMetalMat);
  thrusterCup.name = 'ThrusterCup';
  thrusterCup.position.set(0, -0.46, 0);
  tagExplodable(thrusterCup, [0, -1.0, 0], 0.48, [0.3, -0.8, 0.2]);
  bodyGroup.add(thrusterCup);

  const hoverRingGeo = new THREE.TorusGeometry(0.148, 0.014, 14, 36);
  hoverRingGeo.rotateX(Math.PI / 2);
  const hoverRing = new THREE.Mesh(hoverRingGeo, limeGlowMat);
  hoverRing.name = 'HoverRing';
  hoverRing.position.set(0, -0.525, 0);
  tagExplodable(hoverRing, [0, -1.0, 0.1], 0.65, [0.6, 0.4, -0.5]);
  bodyGroup.add(hoverRing);

  // ---------------------------------------------------------------------------
  // Articulated Neck + Dual Chrome Mechanical Pistons
  // ---------------------------------------------------------------------------
  const neckGroup = new THREE.Group();
  neckGroup.name = 'Neck';
  neckGroup.position.set(0, 0.42, 0);
  bodyGroup.add(neckGroup);

  const neckShaftGeo = new THREE.CylinderGeometry(0.125, 0.155, 0.18, 28);
  const neckShaft = new THREE.Mesh(neckShaftGeo, polishedChromeMat);
  neckShaft.name = 'NeckShaft';
  neckShaft.position.set(0, 0.04, 0);
  tagExplodable(neckShaft, [0, 0.9, -0.1], 0.32, [0.2, -0.5, 0.3]);
  neckGroup.add(neckShaft);

  const neckRingGeo = new THREE.TorusGeometry(0.148, 0.014, 12, 32);
  neckRingGeo.rotateX(Math.PI / 2);
  const neckRing = new THREE.Mesh(neckRingGeo, graphiteGreyMat);
  neckRing.name = 'NeckRing';
  neckRing.position.set(0, 0.04, 0);
  tagExplodable(neckRing, [0, 0.85, 0.25], 0.42, [0.5, 0.3, -0.4]);
  neckGroup.add(neckRing);

  const pistonGeo = new THREE.CylinderGeometry(0.02, 0.024, 0.16, 14);
  [-1, 1].forEach((side) => {
    const piston = new THREE.Mesh(pistonGeo, polishedChromeMat);
    piston.name = side < 0 ? 'LeftNeckPiston' : 'RightNeckPiston';
    piston.position.set(side * 0.155, 0.04, -0.02);
    piston.rotation.z = side * 0.14;
    tagExplodable(piston, [side * 0.85, 0.5, -0.2], 0.48, [0.4, side * 0.7, 0.6]);
    neckGroup.add(piston);
  });

  // ---------------------------------------------------------------------------
  // Futuristic Robot Head, Armor Plates, Mirror Visor & Animated Eyelid Eyes
  // ---------------------------------------------------------------------------
  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.position.set(0, 0.44, 0.02);
  neckGroup.add(headGroup);

  const headShape = createRoundedRectShape(0.84, 0.64, 0.28);
  const headGeo = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelSegments: 10,
    steps: 1,
    bevelSize: 0.18,
    bevelThickness: 0.17,
    curveSegments: 20,
  });
  headGeo.center();
  const headShell = new THREE.Mesh(headGeo, metallicSilverMat);
  headShell.name = 'HeadShell';
  tagExplodable(headShell, [0, 0.85, -0.35], 0.42, [-0.35, 0.35, 0.2]);
  headGroup.add(headShell);

  // Top graphite armored crown crest
  const crownShape = createRoundedRectShape(0.56, 0.36, 0.14);
  const crownGeo = new THREE.ExtrudeGeometry(crownShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    curveSegments: 14,
  });
  crownGeo.center();
  crownGeo.rotateX(Math.PI / 2);
  const crownPlate = new THREE.Mesh(crownGeo, graphiteGreyMat);
  crownPlate.name = 'CrownPlate';
  crownPlate.position.set(0, 0.485, -0.02);
  tagExplodable(crownPlate, [0, 1.0, 0.05], 0.64, [0.6, 0.3, -0.4]);
  headGroup.add(crownPlate);

  // Sleek side graphite cheek armor plates
  const cheekArmorGeo = new THREE.BoxGeometry(0.11, 0.24, 0.36);
  [-1, 1].forEach((side) => {
    const cheekArmor = new THREE.Mesh(cheekArmorGeo, graphiteGreyMat);
    cheekArmor.name = side < 0 ? 'LeftCheekArmor' : 'RightCheekArmor';
    cheekArmor.position.set(side * 0.52, -0.14, 0.08);
    cheekArmor.rotation.z = side * 0.12;
    tagExplodable(cheekArmor, [side * 0.9, -0.2, 0.45], 0.56, [0.5, side * 0.8, 0.4]);
    headGroup.add(cheekArmor);
  });

  const bezelShape = createRoundedRectShape(0.78, 0.54, 0.22);
  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.026,
    bevelThickness: 0.026,
    curveSegments: 18,
  });
  bezelGeo.center();
  const visorBezel = new THREE.Mesh(bezelGeo, obsidianMetalMat);
  visorBezel.name = 'VisorBezel';
  visorBezel.position.set(0, 0, 0.354);
  tagExplodable(visorBezel, [0, 0.25, 1.0], 0.54, [-0.45, 0.35, 0.3]);
  headGroup.add(visorBezel);

  const visorShape = createRoundedRectShape(0.72, 0.48, 0.2);
  const visorGeo = new THREE.ExtrudeGeometry(visorShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 6,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    curveSegments: 18,
  });
  visorGeo.center();
  const visorMesh = new THREE.Mesh(visorGeo, mirrorVisorMat);
  visorMesh.name = 'VisorScreen';
  visorMesh.position.set(0, 0, 0.378);
  tagExplodable(visorMesh, [0, 0.35, 1.0], 0.68, [0.35, -0.45, 0.25]);
  headGroup.add(visorMesh);

  // Expressive illuminated eyes + actual upper & lower mechanical eyelid shutters
  const eyesGroup = new THREE.Group();
  eyesGroup.name = 'Eyes';
  eyesGroup.position.set(0, 0.01, 0.424);
  tagExplodable(eyesGroup, [0, 0.45, 1.0], 0.82, [0.25, 0.45, -0.35]);
  headGroup.add(eyesGroup);

  const eyeGeo = new THREE.CapsuleGeometry(0.068, 0.066, 12, 24);
  eyeGeo.scale(1.02, 1.0, 0.36);

  const irisGeo = new THREE.SphereGeometry(0.036, 18, 18);
  irisGeo.scale(0.95, 1.1, 0.35);

  const glintGeo = new THREE.SphereGeometry(0.016, 12, 12);
  glintGeo.scale(1, 1, 0.35);

  // Upper eyelid shutter geometry pivoted cleanly at its top edge (y = 0)
  const upperLidGeo = new THREE.BoxGeometry(0.185, 0.135, 0.022);
  upperLidGeo.translate(0, -0.0675, 0);

  // Lower eyelid shutter geometry pivoted cleanly at its bottom edge (y = 0)
  const lowerLidGeo = new THREE.BoxGeometry(0.185, 0.115, 0.022);
  lowerLidGeo.translate(0, 0.0575, 0);

  const buildEyeSide = (side: -1 | 1) => {
    const prefix = side < 0 ? 'Left' : 'Right';
    const eyePivot = new THREE.Group();
    eyePivot.name = `${prefix}Eye`;
    eyePivot.position.set(side * 0.182, 0, 0);

    const eyeMesh = new THREE.Mesh(eyeGeo, limeGlowMat);
    eyeMesh.name = `${prefix}EyeMesh`;
    eyeMesh.rotation.z = side * -0.045;

    const irisMesh = new THREE.Mesh(irisGeo, limeIrisMat);
    irisMesh.name = `${prefix}Iris`;
    irisMesh.position.set(0, 0, 0.018);

    const glint = new THREE.Mesh(glintGeo, eyeGlintMat);
    glint.name = `${prefix}Glint`;
    glint.position.set(0.018, 0.042, 0.026);

    // Eyelids sit slightly in front of eyeMesh so closing physically covers the eye
    const upperLid = new THREE.Mesh(upperLidGeo, eyelidMat);
    upperLid.name = `${prefix}UpperLid`;
    upperLid.position.set(0, 0.11, 0.024);
    upperLid.rotation.z = side * -0.04;
    upperLid.scale.set(1, 0.02, 1);

    const lowerLid = new THREE.Mesh(lowerLidGeo, eyelidMat);
    lowerLid.name = `${prefix}LowerLid`;
    lowerLid.position.set(0, -0.11, 0.024);
    lowerLid.rotation.z = side * 0.025;
    lowerLid.scale.set(1, 0.02, 1);

    eyePivot.add(eyeMesh, irisMesh, glint, upperLid, lowerLid);
    eyesGroup.add(eyePivot);
  };

  buildEyeSide(-1);
  buildEyeSide(1);

  // Subtle rounded cheek light nodes tucked beneath the eyes
  const cheekGeo = new THREE.CapsuleGeometry(0.008, 0.022, 6, 12);
  cheekGeo.rotateZ(Math.PI / 2);
  cheekGeo.scale(1, 1, 0.4);
  const leftCheek = new THREE.Mesh(cheekGeo, limeTrimMat);
  leftCheek.name = 'LeftCheek';
  leftCheek.position.set(-0.245, -0.11, -0.004);
  const rightCheek = new THREE.Mesh(cheekGeo, limeTrimMat);
  rightCheek.name = 'RightCheek';
  rightCheek.position.set(0.245, -0.11, -0.004);
  eyesGroup.add(leftCheek, rightCheek);

  // Sculpted Acoustic Side Ear-Pods
  const earBaseGeo = new THREE.CylinderGeometry(0.14, 0.155, 0.095, 28);
  earBaseGeo.rotateZ(Math.PI / 2);
  const earCapGeo = new THREE.SphereGeometry(0.12, 22, 16);
  earCapGeo.scale(0.48, 1, 1);
  const earAccentGeo = new THREE.TorusGeometry(0.13, 0.013, 12, 28);
  earAccentGeo.rotateY(Math.PI / 2);

  [-1, 1].forEach((side) => {
    const earGroup = new THREE.Group();
    earGroup.name = side < 0 ? 'LeftEar' : 'RightEar';
    earGroup.position.set(side * 0.605, 0.01, -0.01);

    const earBase = new THREE.Mesh(earBaseGeo, obsidianMetalMat);
    const earAccent = new THREE.Mesh(earAccentGeo, limeTrimMat);
    earAccent.position.x = side * 0.038;
    const earCap = new THREE.Mesh(earCapGeo, polishedChromeMat);
    earCap.position.x = side * 0.046;

    earGroup.add(earBase, earAccent, earCap);
    tagExplodable(earGroup, [side * 1.0, 0.25, 0.15], 0.68, [0.4, side * 0.9, 0.6]);
    headGroup.add(earGroup);
  });

  // Top Micro-Antenna
  const antennaGroup = new THREE.Group();
  antennaGroup.name = 'Antenna';
  antennaGroup.position.set(0.27, 0.46, -0.04);
  tagExplodable(antennaGroup, [0.45, 1.0, -0.15], 0.72, [0.7, 0.5, -0.9]);
  headGroup.add(antennaGroup);

  const stemBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.048, 0.05, 18),
    obsidianMetalMat
  );
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.023, 0.15, 16),
    polishedChromeMat
  );
  stem.position.y = 0.095;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 18), limeGlowMat);
  tip.name = 'AntennaTip';
  tip.position.y = 0.188;
  antennaGroup.add(stemBase, stem, tip);

  // ---------------------------------------------------------------------------
  // Detailed Articulated Arms (Shoulder Pauldron, Ball Joint, Forearm, Hand)
  // ---------------------------------------------------------------------------
  const shoulderPaudronGeo = new THREE.SphereGeometry(0.115, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const armJointGeo = new THREE.SphereGeometry(0.072, 18, 16);
  const upperArmGeo = new THREE.CylinderGeometry(0.068, 0.062, 0.16, 20);
  const elbowRingGeo = new THREE.TorusGeometry(0.066, 0.012, 10, 22);
  elbowRingGeo.rotateX(Math.PI / 2);
  const forearmGeo = new THREE.CapsuleGeometry(0.078, 0.12, 10, 20);
  const armBandGeo = new THREE.TorusGeometry(0.08, 0.01, 10, 24);
  armBandGeo.rotateX(Math.PI / 2);
  const handGeo = new THREE.SphereGeometry(0.074, 18, 16);
  handGeo.scale(0.92, 1.12, 0.92);

  [-1, 1].forEach((side) => {
    const prefix = side < 0 ? 'Left' : 'Right';
    const armPivot = new THREE.Group();
    armPivot.name = `${prefix}Arm`;
    armPivot.position.set(side * 0.55, 0.13, 0.02);
    bodyGroup.add(armPivot);

    const shoulderJoint = new THREE.Mesh(armJointGeo, obsidianMetalMat);
    shoulderJoint.name = `${prefix}ShoulderJoint`;
    tagExplodable(shoulderJoint, [side * 0.85, 0.3, 0.15], 0.44, [0.4, 0.6, side * 0.5]);

    const pauldron = new THREE.Mesh(shoulderPaudronGeo, graphiteGreyMat);
    pauldron.name = `${prefix}Pauldron`;
    pauldron.position.set(side * 0.02, 0.03, 0);
    pauldron.rotation.z = side * -0.35;
    tagExplodable(pauldron, [side * 1.0, 0.55, 0.2], 0.66, [0.5, -0.4, side * 0.8]);

    const upperArm = new THREE.Mesh(upperArmGeo, metallicSilverMat);
    upperArm.name = `${prefix}UpperArm`;
    upperArm.position.set(0, -0.1, 0);
    tagExplodable(upperArm, [side * 0.95, 0.05, 0.25], 0.54, [-0.5, 0.7, side * 0.4]);

    const elbowRing = new THREE.Mesh(elbowRingGeo, polishedChromeMat);
    elbowRing.name = `${prefix}ElbowRing`;
    elbowRing.position.set(0, -0.175, 0);
    tagExplodable(elbowRing, [side * 0.9, -0.15, 0.35], 0.62, [0.8, 0.3, -0.5]);

    const forearmGroup = new THREE.Group();
    forearmGroup.name = `${prefix}Forearm`;
    forearmGroup.position.set(0, -0.26, 0.01);
    const forearmMesh = new THREE.Mesh(forearmGeo, graphiteGreyMat);
    const armBand = new THREE.Mesh(armBandGeo, limeTrimMat);
    armBand.position.set(0, -0.05, 0);
    const hand = new THREE.Mesh(handGeo, obsidianMetalMat);
    hand.position.set(0, -0.12, 0.01);
    forearmGroup.add(forearmMesh, armBand, hand);
    tagExplodable(forearmGroup, [side * 0.9, -0.45, 0.4], 0.74, [-0.7, side * 0.8, 0.6]);

    armPivot.add(shoulderJoint, pauldron, upperArm, elbowRing, forearmGroup);
  });

  return root;
}
