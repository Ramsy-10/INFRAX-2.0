import * as THREE from 'three';

export type OrganicSculptureController = {
  group: THREE.Group;
  getRaycastTargets: () => THREE.Object3D[];
  triggerExplode: () => void;
  isExploded: () => boolean;
  update: (
    dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    isReducedMotion: boolean
  ) => void;
  dispose: () => void;
};

type ClipVertex = {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  u: number;
  v: number;
};

type FragmentRuntime = {
  mesh: THREE.Mesh;
  homePos: THREE.Vector3;
  explodeDir: THREE.Vector3;
  velocity: THREE.Vector3;
  angVel: THREE.Vector3;
  peakPos: THREE.Vector3;
  peakEuler: THREE.Euler;
  peakQuat: THREE.Quaternion;
  stagger: number;
};

const _identityQuat = new THREE.Quaternion();
const _tempQuat = new THREE.Quaternion();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function smoothMax(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

function easeInOutQuint(t: number): number {
  return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

/**
 * Generates a fine procedural brushed-metal grain texture for realistic
 * micro-specular variation across light silver and dark gunmetal surfaces.
 */
function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 1100; i++) {
      const y = rand() * size;
      const x = rand() * size;
      const len = 28 + rand() * 100;
      const shade = Math.floor(104 + rand() * 48);
      ctx.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, 0.24)`;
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
  tex.repeat.set(2, 3);
  return tex;
}

function createGroundShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 120);
    grad.addColorStop(0, 'rgba(180, 190, 200, 0.06)');
    grad.addColorStop(0.38, 'rgba(14, 16, 18, 0.4)');
    grad.addColorStop(1, 'rgba(8, 10, 8, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 2D Signed Distance Function for a sculpted diagonal lobe.
 * Slightly narrower waist near the center, flaring smoothly into plump rounded tips.
 */
function sdTaperedArm(px: number, py: number, angleRad: number): number {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const u = px * c + py * s;
  const v = -px * s + py * c;

  const halfSpan = 0.74;
  const uClamped = Math.max(-halfSpan, Math.min(halfSpan, u));
  const distToSpine = Math.hypot(u - uClamped, v);

  const t = smoothstep(0.1, halfSpan, Math.abs(uClamped));
  const armRadius = 0.205 + 0.105 * t;

  return distToSpine - armRadius;
}

function sdSculptedX(px: number, py: number): { d: number; d1: number; d2: number } {
  const d1 = sdTaperedArm(px, py, Math.PI * 0.25);
  const d2 = sdTaperedArm(px, py, -Math.PI * 0.25);
  return { d: Math.min(d1, d2), d1, d2 };
}

function findBoundaryRadius(theta: number): number {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  let lo = 0.05;
  let hi = 1.45;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) * 0.5;
    if (sdSculptedX(mid * cosT, mid * sinT).d <= 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function evaluateSculptureHeight(x: number, y: number, rFraction: number): number {
  const { d1, d2 } = sdSculptedX(x, y);
  const inside1 = Math.max(0, -d1);
  const inside2 = Math.max(0, -d2);

  const normDepth = 0.255;
  const t1 = Math.min(1, inside1 / normDepth);
  const t2 = Math.min(1, inside2 / normDepth);
  const h1 = Math.sqrt(Math.max(0, 1 - (1 - t1) * (1 - t1)));
  const h2 = Math.sqrt(Math.max(0, 1 - (1 - t2) * (1 - t2)));

  const baseDome = smoothMax(h1, h2, 0.26);

  // Subtle organic molten-metal contour undulations attenuated cleanly to 0 at perimeter
  const interiorFade = Math.max(0, 1 - rFraction * rFraction);
  const ripple =
    interiorFade *
    (0.036 * Math.sin(x * 3.7 + y * 2.1) +
      0.024 * Math.cos(x * 2.4 - y * 3.8) +
      0.012 * Math.sin((x - y) * 5.2));

  return 0.285 * baseDome + ripple;
}

function lerpVertex(a: ClipVertex, b: ClipVertex, t: number): ClipVertex {
  const nx = a.nx + (b.nx - a.nx) * t;
  const ny = a.ny + (b.ny - a.ny) * t;
  const nz = a.nz + (b.nz - a.nz) * t;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    nx: nx / nLen,
    ny: ny / nLen,
    nz: nz / nLen,
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
  };
}

/**
 * Clips a polygon against the 2D half-plane (x - mx)*dx + (y - my)*dy >= 0
 * while tracking which edges lie along Voronoi fracture cut planes.
 */
function clipPolygonHalfPlane(
  poly: ClipVertex[],
  edgeIsCut: boolean[],
  mx: number,
  my: number,
  dx: number,
  dy: number
): { poly: ClipVertex[]; edgeIsCut: boolean[] } {
  const n = poly.length;
  if (n < 3) return { poly: [], edgeIsCut: [] };

  const outPoly: ClipVertex[] = [];
  const outCut: boolean[] = [];

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const wasCut = edgeIsCut[i];

    const da = (a.x - mx) * dx + (a.y - my) * dy;
    const db = (b.x - mx) * dx + (b.y - my) * dy;
    const aIn = da >= -1e-6;
    const bIn = db >= -1e-6;

    if (aIn && bIn) {
      outPoly.push(a);
      outCut.push(wasCut);
    } else if (aIn && !bIn) {
      outPoly.push(a);
      outCut.push(wasCut);
      const denom = da - db;
      const t = Math.abs(denom) > 1e-8 ? Math.max(0, Math.min(1, da / denom)) : 0.5;
      outPoly.push(lerpVertex(a, b, t));
      outCut.push(true);
    } else if (!aIn && bIn) {
      const denom = da - db;
      const t = Math.abs(denom) > 1e-8 ? Math.max(0, Math.min(1, da / denom)) : 0.5;
      outPoly.push(lerpVertex(a, b, t));
      outCut.push(wasCut);
    }
  }

  return { poly: outPoly, edgeIsCut: outCut };
}

/**
 * Builds 18 solid, watertight 3D Voronoi metallic fragments from the unified
 * sculpted liquid-chrome X surface, preserving exact smooth exterior normals
 * across seams when assembled and revealing brushed gunmetal fracture walls
 * when exploded.
 */
function buildSculptedXFragments(isSoftwareGl: boolean): {
  geometries: THREE.BufferGeometry[];
  centroids: THREE.Vector3[];
} {
  const nTheta = isSoftwareGl ? 144 : 192; // Divisible by 4 so V-notches are exact
  const nHalfPhi = isSoftwareGl ? 22 : 30;
  const nPhi = nHalfPhi * 2;

  const boundaryRadii = new Float32Array(nTheta);
  for (let j = 0; j < nTheta; j++) {
    boundaryRadii[j] = findBoundaryRadius((j / nTheta) * Math.PI * 2);
  }

  // 1. Compute full closed surface temporarily to get exact unsplit exterior normals
  const ringCount = nPhi - 1;
  const totalVerts = 2 + ringCount * nTheta;
  const fullPositions = new Float32Array(totalVerts * 3);
  const fullUvs = new Float32Array(totalVerts * 2);

  const poleZ = evaluateSculptureHeight(0, 0, 0);
  fullPositions[0] = 0;
  fullPositions[1] = 0;
  fullPositions[2] = poleZ;
  fullUvs[0] = 0.5;
  fullUvs[1] = 0.5;

  const backPoleIdx = totalVerts - 1;
  fullPositions[backPoleIdx * 3] = 0;
  fullPositions[backPoleIdx * 3 + 1] = 0;
  fullPositions[backPoleIdx * 3 + 2] = -poleZ;
  fullUvs[backPoleIdx * 2] = 0.5;
  fullUvs[backPoleIdx * 2 + 1] = 0.5;

  for (let i = 1; i < nPhi; i++) {
    const phi = (i / nPhi) * Math.PI;
    const rFraction = Math.sin(phi);
    const sideSign = i < nHalfPhi ? 1 : i > nHalfPhi ? -1 : 0;

    for (let j = 0; j < nTheta; j++) {
      const theta = (j / nTheta) * Math.PI * 2;
      const r = rFraction * boundaryRadii[j];
      const x = r * Math.cos(theta);
      const y = r * Math.sin(theta);
      const z = sideSign === 0 ? 0 : sideSign * evaluateSculptureHeight(x, y, rFraction);

      const vIdx = 1 + (i - 1) * nTheta + j;
      fullPositions[vIdx * 3] = x;
      fullPositions[vIdx * 3 + 1] = y;
      fullPositions[vIdx * 3 + 2] = z;
      fullUvs[vIdx * 2] = 0.5 + x * 0.45;
      fullUvs[vIdx * 2 + 1] = 0.5 + y * 0.45;
    }
  }

  const fullIndices: number[] = [];
  for (let j = 0; j < nTheta; j++) {
    const jNext = (j + 1) % nTheta;
    fullIndices.push(0, 1 + j, 1 + jNext);
  }
  for (let i = 1; i < nPhi - 1; i++) {
    const rowA = 1 + (i - 1) * nTheta;
    const rowB = 1 + i * nTheta;
    for (let j = 0; j < nTheta; j++) {
      const jNext = (j + 1) % nTheta;
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + jNext;
      const d = rowA + jNext;
      fullIndices.push(a, b, d);
      fullIndices.push(b, c, d);
    }
  }
  const lastRingStart = 1 + (ringCount - 1) * nTheta;
  for (let j = 0; j < nTheta; j++) {
    const jNext = (j + 1) % nTheta;
    fullIndices.push(lastRingStart + j, backPoleIdx, lastRingStart + jNext);
  }

  const tempGeo = new THREE.BufferGeometry();
  tempGeo.setAttribute('position', new THREE.BufferAttribute(fullPositions, 3));
  tempGeo.setIndex(fullIndices);
  tempGeo.computeVertexNormals();
  const fullNormals = tempGeo.attributes.normal.array as Float32Array;

  const getClipVertex = (vIdx: number): ClipVertex => ({
    x: fullPositions[vIdx * 3],
    y: fullPositions[vIdx * 3 + 1],
    z: fullPositions[vIdx * 3 + 2],
    nx: fullNormals[vIdx * 3],
    ny: fullNormals[vIdx * 3 + 1],
    nz: fullNormals[vIdx * 3 + 2],
    u: fullUvs[vIdx * 2],
    v: fullUvs[vIdx * 2 + 1],
  });

  // 2. Collect all front-hemisphere triangles (i = 0 .. nHalfPhi - 1)
  const frontTris: [ClipVertex, ClipVertex, ClipVertex][] = [];
  for (let j = 0; j < nTheta; j++) {
    const jNext = (j + 1) % nTheta;
    frontTris.push([getClipVertex(0), getClipVertex(1 + j), getClipVertex(1 + jNext)]);
  }
  for (let i = 1; i < nHalfPhi; i++) {
    const rowA = 1 + (i - 1) * nTheta;
    const rowB = 1 + i * nTheta;
    for (let j = 0; j < nTheta; j++) {
      const jNext = (j + 1) % nTheta;
      const a = getClipVertex(rowA + j);
      const b = getClipVertex(rowB + j);
      const c = getClipVertex(rowB + jNext);
      const d = getClipVertex(rowA + jNext);
      frontTris.push([a, b, d]);
      frontTris.push([b, c, d]);
    }
  }

  tempGeo.dispose();

  // 3. Define 18 symmetric sculptural Voronoi seeds across center & 4 lobes
  const seeds: { x: number; y: number }[] = [
    { x: -0.085, y: 0.045 },
    { x: 0.085, y: -0.045 },
  ];
  const lobeAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (const ang of lobeAngles) {
    seeds.push({ x: 0.35 * Math.cos(ang + 0.04), y: 0.35 * Math.sin(ang + 0.04) });
    seeds.push({ x: 0.65 * Math.cos(ang + 0.16), y: 0.65 * Math.sin(ang + 0.16) });
    seeds.push({ x: 0.67 * Math.cos(ang - 0.15), y: 0.67 * Math.sin(ang - 0.15) });
    seeds.push({ x: 0.91 * Math.cos(ang + 0.01), y: 0.91 * Math.sin(ang + 0.01) });
  }

  const numCells = seeds.length;

  // Per-cell buffers (Group 0 = Exterior Silver Chrome, Group 1 = Interior Brushed Gunmetal)
  type CellBuilder = {
    extPos: number[];
    extNorm: number[];
    extUv: number[];
    intPos: number[];
    intNorm: number[];
    intUv: number[];
  };

  const builders: CellBuilder[] = Array.from({ length: numCells }, () => ({
    extPos: [],
    extNorm: [],
    extUv: [],
    intPos: [],
    intNorm: [],
    intUv: [],
  }));

  const pushTri = (
    posArr: number[],
    normArr: number[],
    uvArr: number[],
    p0: ClipVertex,
    p1: ClipVertex,
    p2: ClipVertex,
    mirrorZ: boolean
  ) => {
    const sign = mirrorZ ? -1 : 1;
    const verts = mirrorZ ? [p0, p2, p1] : [p0, p1, p2];
    for (const vt of verts) {
      posArr.push(vt.x, vt.y, vt.z * sign);
      normArr.push(vt.nx, vt.ny, vt.nz * sign);
      uvArr.push(vt.u, vt.v);
    }
  };

  const pushWallTri = (
    b: CellBuilder,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    nx: number,
    ny: number
  ) => {
    b.intPos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    b.intNorm.push(nx, ny, 0, nx, ny, 0, nx, ny, 0);
    b.intUv.push(ax * 0.5 + 0.5, az * 0.5 + 0.5, bx * 0.5 + 0.5, bz * 0.5 + 0.5, cx * 0.5 + 0.5, cz * 0.5 + 0.5);
  };

  const closestSeedIdx = (x: number, y: number): { first: number; margin: number } => {
    let best = 0;
    let bestD = Infinity;
    let secondD = Infinity;
    for (let s = 0; s < numCells; s++) {
      const dx = x - seeds[s].x;
      const dy = y - seeds[s].y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        secondD = bestD;
        bestD = d;
        best = s;
      } else if (d < secondD) {
        secondD = d;
      }
    }
    return { first: best, margin: Math.sqrt(secondD) - Math.sqrt(bestD) };
  };

  // Precompute normalized half-plane constraints per cell
  const cellPlanes = seeds.map((sk, k) => {
    const planes: { mx: number; my: number; dx: number; dy: number }[] = [];
    for (let m = 0; m < numCells; m++) {
      if (m === k) continue;
      const sm = seeds[m];
      const vx = sk.x - sm.x;
      const vy = sk.y - sm.y;
      const len = Math.hypot(vx, vy) || 1;
      planes.push({
        mx: 0.5 * (sk.x + sm.x),
        my: 0.5 * (sk.y + sm.y),
        dx: vx / len,
        dy: vy / len,
      });
    }
    return planes;
  });

  // 4. Partition every front triangle across Voronoi cells
  for (let t = 0; t < frontTris.length; t++) {
    const tri = frontTris[t];
    const v0 = tri[0];
    const v1 = tri[1];
    const v2 = tri[2];

    const c0 = closestSeedIdx(v0.x, v0.y);
    const c1 = closestSeedIdx(v1.x, v1.y);
    const c2 = closestSeedIdx(v2.x, v2.y);

    // Fast path: convex Voronoi cell guarantees entire triangle is inside when all 3 vertices are strictly inside
    if (c0.first === c1.first && c1.first === c2.first && Math.min(c0.margin, c1.margin, c2.margin) > 1e-4) {
      const b = builders[c0.first];
      pushTri(b.extPos, b.extNorm, b.extUv, v0, v1, v2, false);
      pushTri(b.extPos, b.extNorm, b.extUv, v0, v1, v2, true);
      continue;
    }

    // Clip against candidate cells
    for (let k = 0; k < numCells; k++) {
      let poly: ClipVertex[] = [v0, v1, v2];
      let edgeIsCut: boolean[] = [false, false, false];
      const planes = cellPlanes[k];

      for (let p = 0; p < planes.length; p++) {
        const pl = planes[p];
        const res = clipPolygonHalfPlane(poly, edgeIsCut, pl.mx, pl.my, pl.dx, pl.dy);
        poly = res.poly;
        edgeIsCut = res.edgeIsCut;
        if (poly.length < 3) break;
      }

      if (poly.length < 3) continue;

      const b = builders[k];
      for (let idx = 1; idx < poly.length - 1; idx++) {
        pushTri(b.extPos, b.extNorm, b.extUv, poly[0], poly[idx], poly[idx + 1], false);
        pushTri(b.extPos, b.extNorm, b.extUv, poly[0], poly[idx], poly[idx + 1], true);
      }

      // Emit solid dark-gunmetal interior fracture walls along Voronoi cut edges
      for (let idx = 0; idx < poly.length; idx++) {
        if (!edgeIsCut[idx]) continue;
        const pA = poly[idx];
        const pB = poly[(idx + 1) % poly.length];
        if (pA.z < 1e-4 && pB.z < 1e-4) continue;
        const ex = pB.x - pA.x;
        const ey = pB.y - pA.y;
        const eLen = Math.hypot(ex, ey);
        if (eLen < 1e-5) continue;

        const wnx = ey / eLen;
        const wny = -ex / eLen;

        pushWallTri(b, pA.x, pA.y, pA.z, pA.x, pA.y, -pA.z, pB.x, pB.y, -pB.z, wnx, wny);
        pushWallTri(b, pA.x, pA.y, pA.z, pB.x, pB.y, -pB.z, pB.x, pB.y, pB.z, wnx, wny);
      }
    }
  }

  // 5. Assemble centered BufferGeometry per fragment with 2 material groups
  const geometries: THREE.BufferGeometry[] = [];
  const centroids: THREE.Vector3[] = [];

  for (let k = 0; k < numCells; k++) {
    const b = builders[k];
    const extVertCount = b.extPos.length / 3;
    const intVertCount = b.intPos.length / 3;
    if (extVertCount === 0) continue;

    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < b.extPos.length; i += 3) {
      sumX += b.extPos[i];
      sumY += b.extPos[i + 1];
    }
    const cx = sumX / extVertCount;
    const cy = sumY / extVertCount;
    centroids.push(new THREE.Vector3(cx, cy, 0));

    const totalPos = new Float32Array(b.extPos.length + b.intPos.length);
    const totalNorm = new Float32Array(b.extNorm.length + b.intNorm.length);
    const totalUv = new Float32Array(b.extUv.length + b.intUv.length);

    for (let i = 0; i < b.extPos.length; i += 3) {
      totalPos[i] = b.extPos[i] - cx;
      totalPos[i + 1] = b.extPos[i + 1] - cy;
      totalPos[i + 2] = b.extPos[i + 2];
      totalNorm[i] = b.extNorm[i];
      totalNorm[i + 1] = b.extNorm[i + 1];
      totalNorm[i + 2] = b.extNorm[i + 2];
    }
    for (let i = 0; i < b.extUv.length; i++) {
      totalUv[i] = b.extUv[i];
    }

    const posOffset = b.extPos.length;
    const uvOffset = b.extUv.length;
    for (let i = 0; i < b.intPos.length; i += 3) {
      totalPos[posOffset + i] = b.intPos[i] - cx;
      totalPos[posOffset + i + 1] = b.intPos[i + 1] - cy;
      totalPos[posOffset + i + 2] = b.intPos[i + 2];
      totalNorm[posOffset + i] = b.intNorm[i];
      totalNorm[posOffset + i + 1] = b.intNorm[i + 1];
      totalNorm[posOffset + i + 2] = b.intNorm[i + 2];
    }
    for (let i = 0; i < b.intUv.length; i++) {
      totalUv[uvOffset + i] = b.intUv[i];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(totalPos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(totalNorm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(totalUv, 2));
    geo.clearGroups();
    geo.addGroup(0, extVertCount, 0);
    if (intVertCount > 0) {
      geo.addGroup(extVertCount, intVertCount, 1);
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    geometries.push(geo);
  }

  return { geometries, centroids };
}

/**
 * Creates an interactive, fragmented 3D metallic silver & graphite grey X sculpture
 * matching the reference image, with idle floating, cursor parallax, and
 * click-to-explode physics that seamlessly reconstructs.
 */
export function createOrganicSculpture(isSoftwareGl = false): OrganicSculptureController {
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const root = new THREE.Group();
  root.name = 'InteractiveMetallicXSculpture';

  const rig = new THREE.Group();
  rig.position.set(0, 0.02, 0);
  rig.scale.setScalar(0.9);
  root.add(rig);

  const brushedTex = trackTex(createBrushedMetalTexture());

  // Material 0: Exterior Polished & Brushed Metallic Silver Chrome
  const exteriorSilverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6eaef,
      metalness: 0.98,
      roughness: 0.09,
      roughnessMap: brushedTex,
      bumpMap: brushedTex,
      bumpScale: 0.0018,
      clearcoat: 1.0,
      clearcoatRoughness: 0.035,
      reflectivity: 1.0,
      envMapIntensity: 1.5,
    })
  );

  // Material 1: Interior Fracture Faces — Darker Brushed Gunmetal / Graphite Grey
  const interiorGraphiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3a3f47,
      metalness: 0.9,
      roughness: 0.34,
      roughnessMap: brushedTex,
      bumpMap: brushedTex,
      bumpScale: 0.0035,
      clearcoat: 0.25,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.25,
    })
  );

  const { geometries, centroids } = buildSculptedXFragments(isSoftwareGl);
  const fragments: FragmentRuntime[] = [];
  const raycastTargets: THREE.Object3D[] = [];

  // Deterministic pseudo-random helper for balanced explosion dispersion
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < geometries.length; i++) {
    const geo = geometries[i];
    const homePos = centroids[i];
    const mesh = new THREE.Mesh(geo, [exteriorSilverMat, interiorGraphiteMat]);
    mesh.position.copy(homePos);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    rig.add(mesh);
    raycastTargets.push(mesh);

    // Compute radial outward direction + controlled 3D depth scatter
    const radial = homePos.clone();
    if (radial.lengthSq() < 0.005) {
      radial.set(i % 2 === 0 ? -0.6 : 0.6, i % 2 === 0 ? 0.5 : -0.5, 0);
    }
    radial.normalize();

    const tangent = new THREE.Vector3(-radial.y, radial.x, 0).multiplyScalar((rand() - 0.5) * 0.45);
    const depthZ = (i % 2 === 0 ? 1 : -1) * (0.28 + rand() * 0.48);
    const explodeDir = new THREE.Vector3(
      radial.x + tangent.x,
      radial.y + tangent.y,
      depthZ
    ).normalize();

    const distFromCenter = homePos.length();
    fragments.push({
      mesh,
      homePos: homePos.clone(),
      explodeDir,
      velocity: new THREE.Vector3(),
      angVel: new THREE.Vector3(
        (rand() - 0.5) * 2.2,
        (rand() - 0.5) * 2.4,
        (rand() - 0.5) * 2.0
      ),
      peakPos: homePos.clone(),
      peakEuler: new THREE.Euler(),
      peakQuat: new THREE.Quaternion(),
      stagger: Math.min(0.24, distFromCenter * 0.22),
    });
  }

  // Soft studio contact shadow beneath the sculpture
  const shadowTex = trackTex(createGroundShadowTexture());
  const shadowGeo = new THREE.PlaneGeometry(2.4, 2.4);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, -1.2, 0);
  root.add(contactShadow);

  // Explosion / Reassembly state machine
  type Phase = 'idle' | 'exploding' | 'reassembling' | 'reducedPulse';
  let phase: Phase = 'idle';
  let phaseElapsed = 0;
  const EXPLODE_HOLD_DURATION = 1.4;
  const REASSEMBLE_DURATION = 1.35;
  const REDUCED_PULSE_DURATION = 0.7;

  const baseRotX = 0.055;
  const baseRotY = -0.14;
  let smoothX = 0;
  let smoothY = 0;
  let lastReducedMotion = false;

  const startReassembly = () => {
    phase = 'reassembling';
    phaseElapsed = 0;
    for (const f of fragments) {
      f.peakPos.copy(f.mesh.position);
      f.peakQuat.copy(f.mesh.quaternion);
    }
  };

  const triggerExplode = () => {
    if (lastReducedMotion) {
      phase = 'reducedPulse';
      phaseElapsed = 0;
      return;
    }

    if (phase === 'exploding' && phaseElapsed > 0.35) {
      startReassembly();
      return;
    }

    if (phase === 'reassembling' && phaseElapsed < REASSEMBLE_DURATION * 0.45) {
      return;
    }

    phase = 'exploding';
    phaseElapsed = 0;

    for (const f of fragments) {
      const dist = f.homePos.length();
      // Inner shards get slightly stronger kick while keeping outer tips framed inside viewport
      const impulse = 1.2 + (1 - Math.min(1, dist)) * 0.62;
      f.velocity.copy(f.explodeDir).multiplyScalar(impulse);
      f.peakEuler.set(0, 0, 0);
    }
  };

  const isExploded = () => phase !== 'idle';

  const update = (
    dt: number,
    elapsed: number,
    pointer: { x: number; y: number },
    isReducedMotion: boolean
  ) => {
    lastReducedMotion = isReducedMotion;
    const safeDt = Math.min(Math.max(dt, 0), 0.05);

    if (isReducedMotion) {
      rig.rotation.set(baseRotX, baseRotY, 0);
      rig.position.set(0, 0.02, 0);

      if (phase === 'reducedPulse') {
        phaseElapsed += safeDt;
        const p = Math.min(1, phaseElapsed / REDUCED_PULSE_DURATION);
        const pulse = Math.sin(p * Math.PI);
        rig.scale.setScalar(0.9 * (1 + pulse * 0.035));
        if (p >= 1) {
          phase = 'idle';
          rig.scale.setScalar(0.9);
        }
      } else {
        rig.scale.setScalar(0.9);
      }

      for (const f of fragments) {
        f.mesh.position.copy(f.homePos);
        f.mesh.quaternion.copy(_identityQuat);
      }
      contactShadow.scale.setScalar(1);
      return;
    }

    rig.scale.setScalar(0.9);
    smoothX = THREE.MathUtils.damp(smoothX, pointer.x, 3.2, safeDt);
    smoothY = THREE.MathUtils.damp(smoothY, pointer.y, 3.2, safeDt);

    // Subtle idle float & gentle cursor-reactive tilt
    const floatY = Math.sin(elapsed * 0.72) * 0.035;
    rig.position.y = 0.02 + floatY + smoothY * -0.025;
    rig.position.x = smoothX * 0.035;
    contactShadow.scale.setScalar(1 - floatY * 0.6);

    rig.rotation.x = baseRotX + Math.sin(elapsed * 0.44) * 0.026 + smoothY * 0.14;
    rig.rotation.y = baseRotY + Math.sin(elapsed * 0.35) * 0.085 + smoothX * 0.22;
    rig.rotation.z = Math.cos(elapsed * 0.29) * 0.016 - smoothX * 0.028;

    // Fragment physics & seamless reconstruction
    if (phase === 'exploding') {
      phaseElapsed += safeDt;
      const drag = Math.exp(-3.15 * safeDt);
      const rotDrag = Math.exp(-1.9 * safeDt);

      for (const f of fragments) {
        f.velocity.multiplyScalar(drag);
        f.mesh.position.addScaledVector(f.velocity, safeDt);
        // Subtle suspended micro-drift after initial burst
        f.mesh.position.y += Math.sin(elapsed * 1.4 + f.homePos.x * 3.0) * 0.018 * safeDt;

        f.angVel.multiplyScalar(rotDrag);
        f.mesh.rotation.x += f.angVel.x * safeDt;
        f.mesh.rotation.y += f.angVel.y * safeDt;
        f.mesh.rotation.z += f.angVel.z * safeDt;
      }

      if (phaseElapsed >= EXPLODE_HOLD_DURATION) {
        startReassembly();
      }
    } else if (phase === 'reassembling') {
      phaseElapsed += safeDt;
      let allDone = true;

      for (const f of fragments) {
        const localTime = Math.max(0, phaseElapsed - f.stagger);
        const span = Math.max(0.4, REASSEMBLE_DURATION - f.stagger);
        const rawT = Math.min(1, localTime / span);
        if (rawT < 1) allDone = false;

        const eased = easeInOutQuint(rawT);
        f.mesh.position.lerpVectors(f.peakPos, f.homePos, eased);
        _tempQuat.copy(f.peakQuat).slerp(_identityQuat, eased);
        f.mesh.quaternion.copy(_tempQuat);
      }

      if (allDone) {
        phase = 'idle';
        for (const f of fragments) {
          f.mesh.position.copy(f.homePos);
          f.mesh.quaternion.copy(_identityQuat);
        }
      }
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group: root,
    getRaycastTargets: () => raycastTargets,
    triggerExplode,
    isExploded,
    update,
    dispose,
  };
}
