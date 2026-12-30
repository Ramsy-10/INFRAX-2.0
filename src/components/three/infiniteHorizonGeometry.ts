import * as THREE from 'three';

export interface MetallicTextureSet {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  shadowTexture: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates procedural brushed-graphite micro-detail textures and contact shadow map.
 * Zero external image dependencies / zero 404s.
 */
export function createMetallicTextureSet(maxAnisotropy: number): MetallicTextureSet {
  // 1. Directional brushed metal roughness & bump maps (512x512 seamless-feel grain)
  const size = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (rCtx && bCtx) {
    rCtx.fillStyle = '#5c5c5c';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Longitudinal micro-brushing streaks flowing along U (length of ribbon)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 2400; i += 1) {
      const y = rand() * size;
      const x = rand() * size;
      const len = 70 + rand() * 240;
      const alpha = 0.03 + rand() * 0.085;
      const bright = rand() > 0.45;
      rCtx.fillStyle = bright
        ? `rgba(180,180,180,${alpha})`
        : `rgba(38,38,38,${alpha})`;
      rCtx.fillRect(x, y, len, 1 + rand() * 1.4);
      if (x + len > size) {
        rCtx.fillRect(0, y, x + len - size, 1 + rand() * 1.4);
      }

      bCtx.fillStyle = bright
        ? `rgba(210,210,210,${alpha * 0.9})`
        : `rgba(45,45,45,${alpha * 0.9})`;
      bCtx.fillRect(x, y, len, 1);
      if (x + len > size) {
        bCtx.fillRect(0, y, x + len - size, 1);
      }
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 1);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 1);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);

  // 2. Soft elliptical contact shadow map
  const sSize = 512;
  const sCanvas = document.createElement('canvas');
  sCanvas.width = sSize;
  sCanvas.height = sSize;
  const sCtx = sCanvas.getContext('2d');
  if (sCtx) {
    sCtx.clearRect(0, 0, sSize, sSize);
    const grad = sCtx.createRadialGradient(
      sSize / 2,
      sSize / 2,
      sSize * 0.06,
      sSize / 2,
      sSize / 2,
      sSize * 0.49
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
    grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.52)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, sSize, sSize);
  }
  const shadowTexture = new THREE.CanvasTexture(sCanvas);
  shadowTexture.colorSpace = THREE.SRGBColorSpace;

  return {
    roughnessMap,
    bumpMap,
    shadowTexture,
    dispose: () => {
      roughnessMap.dispose();
      bumpMap.dispose();
      shadowTexture.dispose();
    },
  };
}

interface RibbonOptions {
  segments: number;
  pointAt: (t: number, target: THREE.Vector3) => void;
  widthAt: (t: number) => number;
  thicknessAt: (t: number) => number;
  twistAt: (t: number) => number;
  closed?: boolean;
}

/**
 * Generates an architectural ribbon BufferGeometry with a chamfered 8-point cross-section,
 * giving substantial thickness, wide flat specular faces, and crisp beveled edges.
 */
function createSculptedRibbonGeometry(options: RibbonOptions): THREE.BufferGeometry {
  const { segments, pointAt, widthAt, thicknessAt, twistAt, closed = true } = options;

  // Chamfered architectural rectangular profile (normalized around [-1, 1])
  const profile: Array<[number, number]> = [
    [-0.78, 1.0],
    [0.78, 1.0],
    [1.0, 0.52],
    [1.0, -0.52],
    [0.78, -1.0],
    [-0.78, -1.0],
    [-1.0, -0.52],
    [-1.0, 0.52],
  ];
  const profileCount = profile.length;
  const ringCount = closed ? segments + 1 : segments;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pCurr = new THREE.Vector3();
  const pPrev = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const rotRight = new THREE.Vector3();
  const rotNormal = new THREE.Vector3();

  const eps = 0.002;
  const sampleCount = closed ? segments : segments - 1;

  for (let i = 0; i < ringCount; i += 1) {
    const t = closed ? (i % segments) / segments : i / sampleCount;
    const tPrev = closed ? (t - eps + 1) % 1 : Math.max(0, t - eps);
    const tNext = closed ? (t + eps) % 1 : Math.min(1, t + eps);

    pointAt(t, pCurr);
    pointAt(tPrev, pPrev);
    pointAt(tNext, pNext);

    tangent.subVectors(pNext, pPrev).normalize();

    const refUp = Math.abs(tangent.dot(worldUp)) > 0.92 ? altUp : worldUp;
    right.crossVectors(tangent, refUp).normalize();
    normal.crossVectors(right, tangent).normalize();

    const angle = twistAt(t);
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    rotRight.copy(right).multiplyScalar(c).addScaledVector(normal, s);
    rotNormal.copy(right).multiplyScalar(-s).addScaledVector(normal, c);

    const w = widthAt(t) * 0.5;
    const h = thicknessAt(t) * 0.5;

    for (let j = 0; j < profileCount; j += 1) {
      const [px, py] = profile[j];
      const vx = pCurr.x + rotRight.x * px * w + rotNormal.x * py * h;
      const vy = pCurr.y + rotRight.y * px * w + rotNormal.y * py * h;
      const vz = pCurr.z + rotRight.z * px * w + rotNormal.z * py * h;

      positions.push(vx, vy, vz);
      uvs.push((i / segments) * 2.0, j / profileCount);
    }
  }

  for (let i = 0; i < ringCount - 1; i += 1) {
    const rowA = i * profileCount;
    const rowB = (i + 1) * profileCount;
    for (let j = 0; j < profileCount; j += 1) {
      const jNext = (j + 1) % profileCount;
      const a = rowA + j;
      const b = rowA + jNext;
      const c = rowB + jNext;
      const d = rowB + j;

      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export interface InfiniteHorizonBuild {
  root: THREE.Group;
  dispose: () => void;
}

/**
 * Assembles the original "Infinite Horizon" monumental architectural sculpture
 * as a 10-part composite THREE.Group resting flush on y = 0.
 */
export function buildInfiniteHorizonSculpture(
  textures: MetallicTextureSet
): InfiniteHorizonBuild {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Distinct PBR material finishes (varied roughness >= 0.25 across adjacent layers)
  const brushedTitanium = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x5c6260,
      metalness: 0.94,
      roughness: 0.22,
      roughnessMap: textures.roughnessMap,
      bumpMap: textures.bumpMap,
      bumpScale: 0.015,
      anisotropy: 0.85,
      anisotropyRotation: 0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.32,
      envMapIntensity: 1.35,
    })
  );

  const beadBlastedGraphite = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x262a29,
      metalness: 0.86,
      roughness: 0.5,
      bumpMap: textures.bumpMap,
      bumpScale: 0.012,
      envMapIntensity: 1.05,
    })
  );

  const darkAnodizedCore = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x181c1b,
      metalness: 0.78,
      roughness: 0.62,
      envMapIntensity: 0.95,
    })
  );

  const satinSteelAccent = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x767d7a,
      metalness: 0.96,
      roughness: 0.16,
      anisotropy: 0.9,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.5,
    })
  );

  // Subtle recessed lime-green architectural seam channel (#AEDD00 — selective, never neon flood)
  const limeEdgeChannel = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaedd00,
      emissive: 0xaedd00,
      emissiveIntensity: 1.65,
      roughness: 0.28,
      metalness: 0.2,
    })
  );

  const addRibbonMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = true) => {
    const mesh = new THREE.Mesh(track(geo), mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // PART 1 — Primary Sweeping Horizon Crown (Monumental brushed titanium wave loop)
  addRibbonMesh(
    createSculptedRibbonGeometry({
      segments: 220,
      pointAt: (t, out) => {
        const a = t * Math.PI * 2;
        const x = 9.4 * Math.sin(a) + 1.8 * Math.sin(3 * a);
        const y = 3.0 + 2.35 * Math.cos(2 * a) + 0.55 * Math.sin(a);
        const z = 4.2 * Math.cos(a) - 1.3 * Math.sin(2 * a);
        out.set(x, y, z);
      },
      widthAt: (t) => 1.55 + 0.65 * Math.sin(t * Math.PI * 4 + 0.6),
      thicknessAt: (t) => 0.48 + 0.18 * Math.cos(t * Math.PI * 6),
      twistAt: (t) => Math.sin(t * Math.PI * 2) * 0.95 + t * Math.PI * 2 * 0.5,
    }),
    brushedTitanium
  );

  // PART 2 — Interlocking Counter-Loop (Matte bead-blasted graphite weaving opposite phase)
  addRibbonMesh(
    createSculptedRibbonGeometry({
      segments: 200,
      pointAt: (t, out) => {
        const a = t * Math.PI * 2 + Math.PI * 0.35;
        const x = 8.2 * Math.sin(a) - 1.3 * Math.sin(2 * a);
        const y = 2.65 + 1.95 * Math.sin(2 * a + 0.4) + 0.35 * Math.cos(3 * a);
        const z = 3.8 * Math.cos(a) + 1.15 * Math.cos(2 * a);
        out.set(x, y, z);
      },
      widthAt: (t) => 1.28 + 0.45 * Math.cos(t * Math.PI * 4),
      thicknessAt: (t) => 0.42 + 0.14 * Math.sin(t * Math.PI * 4),
      twistAt: (t) => -Math.cos(t * Math.PI * 2) * 1.1 + 0.4,
    }),
    beadBlastedGraphite
  );

  // PART 3 — Outer Crest Mirror Fin (Sharp high-reflectance satin steel edge sweeping wide)
  addRibbonMesh(
    createSculptedRibbonGeometry({
      segments: 200,
      pointAt: (t, out) => {
        const a = t * Math.PI * 2;
        const x = 10.6 * Math.sin(a) + 0.9 * Math.sin(3 * a);
        const y = 2.35 + 1.85 * Math.cos(2 * a - 0.18) + 0.25 * Math.sin(a);
        const z = 4.95 * Math.cos(a) - 0.8 * Math.sin(2 * a);
        out.set(x, y, z);
      },
      widthAt: (t) => 0.62 + 0.22 * Math.sin(t * Math.PI * 6),
      thicknessAt: () => 0.26,
      twistAt: (t) => Math.sin(t * Math.PI * 2) * 1.05 + 0.22,
    }),
    satinSteelAccent
  );

  // PART 4 — Lower Grounded Cradle Ribbon (Heavy dark anodized structural sweep)
  addRibbonMesh(
    createSculptedRibbonGeometry({
      segments: 180,
      pointAt: (t, out) => {
        const a = t * Math.PI * 2 + 0.9;
        const x = 7.4 * Math.sin(a);
        const y = 1.45 + 0.92 * Math.sin(2 * a);
        const z = 3.2 * Math.cos(a) + 0.7 * Math.sin(3 * a);
        out.set(x, y, z);
      },
      widthAt: () => 1.35,
      thicknessAt: () => 0.56,
      twistAt: (t) => Math.cos(t * Math.PI * 2) * 0.65,
    }),
    darkAnodizedCore
  );

  // PART 5 — Inner Tension Vault (Central sculpted steel loop framing the interior portal)
  addRibbonMesh(
    createSculptedRibbonGeometry({
      segments: 170,
      pointAt: (t, out) => {
        const a = t * Math.PI * 2;
        const x = 5.1 * Math.sin(a);
        const y = 2.95 + 1.55 * Math.cos(2 * a + 0.75);
        const z = 2.65 * Math.cos(a) + 0.85 * Math.sin(2 * a);
        out.set(x, y, z);
      },
      widthAt: (t) => 0.95 + 0.3 * Math.cos(t * Math.PI * 2),
      thicknessAt: () => 0.38,
      twistAt: (t) => t * Math.PI * 2,
    }),
    satinSteelAccent
  );

  // PART 6 & 7 — Sculptural Interior Vault Struts (organic beveled arches connecting tiers)
  const archA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.2, 0.7, 2.2),
    new THREE.Vector3(-2.6, 3.6, 0.9),
    new THREE.Vector3(0.0, 4.35, -0.35),
    new THREE.Vector3(2.8, 3.25, -1.2),
    new THREE.Vector3(4.5, 0.85, -2.0),
  ]);
  addRibbonMesh(new THREE.TubeGeometry(archA, 96, 0.34, 14, false), beadBlastedGraphite);

  const archB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.8, 1.0, -1.9),
    new THREE.Vector3(-1.8, 2.75, -1.45),
    new THREE.Vector3(0.6, 2.1, 0.4),
    new THREE.Vector3(3.1, 3.85, 1.1),
    new THREE.Vector3(5.0, 0.95, 1.7),
  ]);
  addRibbonMesh(new THREE.TubeGeometry(archB, 96, 0.28, 14, false), brushedTitanium);

  // PART 8 & 9 — Selective Recessed Lime-Green Architectural Seam Channels (#AEDD00)
  addRibbonMesh(
    createSculptedRibbonGeometry({
      segments: 200,
      pointAt: (t, out) => {
        const a = t * Math.PI * 2;
        const x = 9.05 * Math.sin(a) + 1.65 * Math.sin(3 * a);
        const y = 2.86 + 2.24 * Math.cos(2 * a) + 0.52 * Math.sin(a);
        const z = 3.92 * Math.cos(a) - 1.24 * Math.sin(2 * a);
        out.set(x, y, z);
      },
      widthAt: () => 0.085,
      thicknessAt: () => 0.045,
      twistAt: (t) => Math.sin(t * Math.PI * 2) * 0.95 + t * Math.PI * 2 * 0.5,
    }),
    limeEdgeChannel,
    false
  );

  addRibbonMesh(
    createSculptedRibbonGeometry({
      segments: 160,
      pointAt: (t, out) => {
        const a = t * Math.PI * 2;
        const x = 4.92 * Math.sin(a);
        const y = 2.84 + 1.48 * Math.cos(2 * a + 0.75);
        const z = 2.5 * Math.cos(a) + 0.8 * Math.sin(2 * a);
        out.set(x, y, z);
      },
      widthAt: () => 0.06,
      thicknessAt: () => 0.035,
      twistAt: (t) => t * Math.PI * 2,
    }),
    limeEdgeChannel,
    false
  );

  // Ensure the lowest point of the entire composite sculpture rests flush at y = 0.02
  root.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(root);
  root.position.y -= bbox.min.y - 0.02;

  // PART 10 — Soft Grounded Contact Shadow Plane beneath monument
  const shadowPlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(34, 22)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  return {
    root,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
