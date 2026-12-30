import * as THREE from 'three';

export interface TrophySculptureController {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    isReducedMotion: boolean
  ) => void;
  dispose: () => void;
}

function createGroundShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
    grad.addColorStop(0, 'rgba(174, 221, 0, 0.18)');
    grad.addColorStop(0.4, 'rgba(212, 175, 55, 0.25)');
    grad.addColorStop(1, 'rgba(8, 9, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a sculptural golden film reel (Peoples Choice Trophy).
 */
export function createTrophySculpture(_isSoftwareGl = false): TrophySculptureController {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const root = new THREE.Group();
  root.name = 'PeoplesChoiceTrophy';

  const rig = new THREE.Group();
  rig.position.set(0, -0.1, 0);
  root.add(rig);

  // Premium Gold & Obsidian Materials
  const polishedGold = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf5c542,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.8,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.8,
    })
  );

  const brushedDarkMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16181b,
      metalness: 0.88,
      roughness: 0.35,
      envMapIntensity: 1.3,
    })
  );

  const obsidianBase = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0c0e10,
      metalness: 0.9,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    })
  );

  const infraLimeAccent = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaedd00,
      emissive: 0xaedd00,
      emissiveIntensity: 0.5,
      metalness: 0.4,
      roughness: 0.2,
      envMapIntensity: 1.2,
    })
  );

  // 1. Trophy Base (Stepped Obsidian Pedestal)
  const baseGeo1 = trackGeo(new THREE.CylinderGeometry(0.72, 0.82, 0.16, 48));
  const baseMesh1 = new THREE.Mesh(baseGeo1, obsidianBase);
  baseMesh1.position.y = -0.92;
  baseMesh1.castShadow = true;
  baseMesh1.receiveShadow = true;
  rig.add(baseMesh1);

  const baseGeo2 = trackGeo(new THREE.CylinderGeometry(0.56, 0.7, 0.12, 48));
  const baseMesh2 = new THREE.Mesh(baseGeo2, brushedDarkMetal);
  baseMesh2.position.y = -0.81;
  baseMesh2.castShadow = true;
  baseMesh2.receiveShadow = true;
  rig.add(baseMesh2);

  // 2. Central Stem
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.22, 0.75, 32));
  const stemMesh = new THREE.Mesh(stemGeo, polishedGold);
  stemMesh.position.y = -0.38;
  stemMesh.castShadow = true;
  rig.add(stemMesh);

  // 3. Main Sculptural Element: Golden Film Reel (The People's Choice Award)
  const reelGroup = new THREE.Group();
  reelGroup.position.y = 0.42;
  rig.add(reelGroup);

  const outerFlangeGeo = trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 0.14, 48));
  outerFlangeGeo.rotateX(Math.PI / 2);
  const flangeFront = new THREE.Mesh(outerFlangeGeo, polishedGold);
  flangeFront.position.z = 0.12;
  flangeFront.castShadow = true;
  reelGroup.add(flangeFront);

  const flangeBack = new THREE.Mesh(outerFlangeGeo, polishedGold);
  flangeBack.position.z = -0.12;
  flangeBack.castShadow = true;
  reelGroup.add(flangeBack);

  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.36, 32));
  hubGeo.rotateX(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeo, brushedDarkMetal);
  hubMesh.castShadow = true;
  reelGroup.add(hubMesh);

  // Film Reel Spoke Windows (4 rectangular cutouts represented by inner rings or decorative slots)
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const windowGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.38, 0.28));
    const windowMesh = new THREE.Mesh(windowGeo, obsidianBase);
    windowMesh.position.set(Math.cos(angle) * 0.5, Math.sin(angle) * 0.5, 0);
    windowMesh.rotation.z = angle;
    reelGroup.add(windowMesh);
  }

  // 4. Flowing Cinematic Film Strip Wrapping Around the Reel
  const curvePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    const angle = t * Math.PI * 3.5;
    const r = 1.05 + Math.sin(t * Math.PI * 2) * 0.12;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const y = (t - 0.5) * 1.2;
    curvePoints.push(new THREE.Vector3(x, y, z));
  }
  const filmCurve = new THREE.CatmullRomCurve3(curvePoints);
  const filmStripGeo = trackGeo(new THREE.TubeGeometry(filmCurve, 96, 0.05, 8, false));
  const filmStripMesh = new THREE.Mesh(filmStripGeo, brushedDarkMetal);
  filmStripMesh.castShadow = true;
  rig.add(filmStripMesh);

  // 5. Crown Star / InfraX Accent
  const starGeo = trackGeo(new THREE.OctahedronGeometry(0.22, 0));
  const starMesh = new THREE.Mesh(starGeo, infraLimeAccent);
  starMesh.position.y = 1.38;
  starMesh.castShadow = true;
  rig.add(starMesh);

  // 6. Ground Shadow Plane
  const shadowTex = trackTex(createGroundShadowTexture());
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(2.8, 2.8));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, -1.02, 0);
  root.add(contactShadow);

  const baseRotX = 0.15;
  const baseRotY = -0.3;
  let smoothX = 0;
  let smoothY = 0;

  const update = (
    dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    isReducedMotion: boolean
  ) => {
    if (isReducedMotion) {
      rig.position.set(0, -0.1, 0);
      rig.rotation.set(baseRotX, baseRotY, 0);
      reelGroup.rotation.set(0, 0, 0);
      starMesh.rotation.set(0, 0, 0);
      contactShadow.scale.setScalar(1);
      return;
    }

    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    smoothX = THREE.MathUtils.damp(smoothX, pointer.x, 3.0, safeDt);
    smoothY = THREE.MathUtils.damp(smoothY, pointer.y, 3.0, safeDt);

    const floatY = Math.sin(elapsed * 1.2) * 0.04;
    rig.position.y = -0.1 + floatY;
    contactShadow.scale.setScalar(1 - floatY * 1.2);

    rig.rotation.x = baseRotX + smoothY * 0.2;
    rig.rotation.y = baseRotY + elapsed * 0.4 + smoothX * 0.3;
    reelGroup.rotation.z = Math.sin(elapsed * 0.8) * 0.15;
    starMesh.rotation.y = elapsed * 1.5;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group: root,
    update,
    dispose,
  };
}
