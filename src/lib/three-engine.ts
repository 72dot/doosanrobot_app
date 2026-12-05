import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { OBB } from 'three/addons/math/OBB.js';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';
import {
  EffectComposer as PPComposer,
  RenderPass as PPRenderPass,
  EffectPass as PPEffectPass,
  SMAAEffect as PPSMAAEffect,
  Effect,
  BlendFunction
} from 'postprocessing';
import { getDracoLoader } from './draco-loader';
import gsap from 'gsap';
import { useViewerStore, JointConfig, JointTelemetry } from '@/store/useViewerStore';
import { triggerHaptic } from './haptic-utils';
import { resolveCssColor } from './color-utils';

const toRad = (deg: number) => deg * (Math.PI / 180);
const toDeg = (rad: number) => rad * (180 / Math.PI);
const roundDeg = (deg: number) => Math.round(deg * 10) / 10;

const digitalGlitchFragmentShader = /* glsl */ `
uniform float uActive;
uniform float uAmount;
uniform float uAngle;
uniform float uSeed;
uniform float uSeedX;
uniform float uSeedY;
uniform float uDistortionX;
uniform float uDistortionY;
uniform float uColS;

float rand(vec2 co) {
  return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uActive < 0.5) {
    outputColor = inputColor;
    return;
  }
  vec2 p = uv;
  float xs = floor(gl_FragCoord.x / 0.5);
  float ys = floor(gl_FragCoord.y / 0.5);
  float disp = rand(p * uSeed);

  if (p.y < uDistortionX + uColS && p.y > uDistortionX - uColS * uSeed) {
    if (uSeedX > 0.0) {
      p.y = 1.0 - (p.y + uDistortionY);
    } else {
      p.y = uDistortionY;
    }
  }
  if (p.x < uDistortionY + uColS && p.x > uDistortionY - uColS * uSeed) {
    if (uSeedY > 0.0) {
      p.x = uDistortionX;
    } else {
      p.x = 1.0 - (p.x + uDistortionX);
    }
  }
  p.x += disp * uSeedX * (uSeed / 5.0);
  p.y += disp * uSeedY * (uSeed / 5.0);

  // RGB Shift (색수차 - Chromatic Aberration)
  vec2 offset = uAmount * vec2(cos(uAngle), sin(uAngle));
  vec4 cr = texture2D(inputBuffer, p + offset);
  vec4 cga = texture2D(inputBuffer, p);
  vec4 cb = texture2D(inputBuffer, p - offset);
  vec4 finalCol = vec4(cr.r, cga.g, cb.b, cga.a);

  // Mild noise
  vec4 snow = 200.0 * uAmount * vec4(rand(vec2(xs * uSeed, ys * uSeed * 50.0)) * 0.2);
  finalCol += snow;

  outputColor = finalCol;
}
`;

export class DigitalGlitchEffect extends Effect {
  private activeUniform: THREE.Uniform<number>;
  private amountUniform: THREE.Uniform<number>;
  private angleUniform: THREE.Uniform<number>;
  private seedUniform: THREE.Uniform<number>;
  private seedXUniform: THREE.Uniform<number>;
  private seedYUniform: THREE.Uniform<number>;
  private distortionXUniform: THREE.Uniform<number>;
  private distortionYUniform: THREE.Uniform<number>;
  private colSUniform: THREE.Uniform<number>;

  constructor() {
    const activeUniform = new THREE.Uniform(0.0);
    const amountUniform = new THREE.Uniform(0.008);
    const angleUniform = new THREE.Uniform(0.0);
    const seedUniform = new THREE.Uniform(0.02);
    const seedXUniform = new THREE.Uniform(0.02);
    const seedYUniform = new THREE.Uniform(0.02);
    const distortionXUniform = new THREE.Uniform(0.5);
    const distortionYUniform = new THREE.Uniform(0.6);
    const colSUniform = new THREE.Uniform(0.05);

    super('DigitalGlitchEffect', digitalGlitchFragmentShader, {
      uniforms: new Map([
        ['uActive', activeUniform],
        ['uAmount', amountUniform],
        ['uAngle', angleUniform],
        ['uSeed', seedUniform],
        ['uSeedX', seedXUniform],
        ['uSeedY', seedYUniform],
        ['uDistortionX', distortionXUniform],
        ['uDistortionY', distortionYUniform],
        ['uColS', colSUniform]
      ])
    });

    this.activeUniform = activeUniform;
    this.amountUniform = amountUniform;
    this.angleUniform = angleUniform;
    this.seedUniform = seedUniform;
    this.seedXUniform = seedXUniform;
    this.seedYUniform = seedYUniform;
    this.distortionXUniform = distortionXUniform;
    this.distortionYUniform = distortionYUniform;
    this.colSUniform = colSUniform;
  }

  setActive(active: boolean) {
    this.activeUniform.value = active ? 1.0 : 0.0;
  }

  get isActive(): boolean {
    return this.activeUniform.value > 0.5;
  }

  updateParameters(mode: 'mild' | 'wild' = 'mild') {
    if (!this.isActive) return;
    if (mode === 'mild') {
      this.amountUniform.value = Math.random() / 90.0;
      this.angleUniform.value = THREE.MathUtils.randFloat(-Math.PI, Math.PI);
      this.distortionXUniform.value = THREE.MathUtils.randFloat(0, 1);
      this.distortionYUniform.value = THREE.MathUtils.randFloat(0, 1);
      this.seedXUniform.value = THREE.MathUtils.randFloat(-0.3, 0.3);
      this.seedYUniform.value = THREE.MathUtils.randFloat(-0.3, 0.3);
      this.seedUniform.value = Math.random();
    } else {
      this.amountUniform.value = Math.random() / 30.0;
      this.angleUniform.value = THREE.MathUtils.randFloat(-Math.PI, Math.PI);
      this.distortionXUniform.value = THREE.MathUtils.randFloat(0, 1);
      this.distortionYUniform.value = THREE.MathUtils.randFloat(0, 1);
      this.seedXUniform.value = THREE.MathUtils.randFloat(-1.0, 1.0);
      this.seedYUniform.value = THREE.MathUtils.randFloat(-1.0, 1.0);
      this.seedUniform.value = Math.random();
    }
  }
}

function hexToSRGBVector(hex: string): THREE.Vector3 {
  const cleanHex = hex.replace('#', '').trim();
  if (cleanHex.length === 3) {
    const r = parseInt(cleanHex[0] + cleanHex[0], 16) / 255;
    const g = parseInt(cleanHex[1] + cleanHex[1], 16) / 255;
    const b = parseInt(cleanHex[2] + cleanHex[2], 16) / 255;
    return new THREE.Vector3(r, g, b);
  }
  const r = parseInt(cleanHex.substring(0, 2) || 'ff', 16) / 255;
  const g = parseInt(cleanHex.substring(2, 4) || 'ff', 16) / 255;
  const b = parseInt(cleanHex.substring(4, 6) || 'ff', 16) / 255;
  return new THREE.Vector3(r, g, b);
}

export interface CableItemConfig {
  id?: string;
  start?: string;
  end?: string;
  radius?: number;
  tension?: number;
  startTension?: number;
  endTension?: number;
  tubularSegments?: number;
  radialSegments?: number;
}

export interface CablesConfig {
  enabled: boolean;
  count: number;
  prefix: string;
  material: string;
  radius: number;
  tubularSegments: number;
  radialSegments: number;
  tension: number;
  items?: CableItemConfig[];
}

export interface BasePlateConfig {
  enabled: boolean;
  target: string;
  radius: number;
  shadow_radius?: number;
  shadow_offset_x?: number;
  shadow_offset_z?: number;
  shadow_far?: number;
  rt_size?: number;
  shadow_blur: number;
  shadow_blur_min?: number;
  shadow_blur_max?: number;
  shadow_blur_falloff?: number;
  shadow_falloff?: number;
  shadow_darkness: number;
  shadow_opacity: number;
  plane_color: string;
  plane_opacity: number;
}

export const DEFAULT_BASE_PLATE_CONFIG: BasePlateConfig = {
  enabled: true,
  target: "base_joint",
  radius: 2.5,
  shadow_radius: 0,
  shadow_offset_x: 0,
  shadow_offset_z: 0,
  shadow_far: 0.75,
  rt_size: 1024,
  shadow_blur: 0.5,
  shadow_blur_min: 0.1,
  shadow_blur_max: 2.0,
  shadow_blur_falloff: 1.3,
  shadow_falloff: 1.3,
  shadow_darkness: 1.0,
  shadow_opacity: 1,
  plane_color: "var(--color-doosan-bg)",
  plane_opacity: 1
};

export const DEFAULT_CABLES_CONFIG: CablesConfig = {
  enabled: false,
  count: 0,
  prefix: 'hose',
  material: 'HD.cable',
  radius: 0.04,
  tubularSegments: 32,
  radialSegments: 16,
  tension: 0.45,
  items: []
};

export interface PistonItemConfig {
  id?: string;
  anchorA?: string;
  anchorB?: string;
  start?: string;
  end?: string;
}

export interface PistonsConfig {
  enabled: boolean;
  items?: PistonItemConfig[];
}

export const DEFAULT_PISTONS_CONFIG: PistonsConfig = {
  enabled: true,
  items: []
};

export interface JointConstraintRef {
  src: (number | string)[];
  dst: (number | string)[];
}

export interface JointConstraintRule {
  target: string;
  minRef?: JointConstraintRef;
  maxRef?: JointConstraintRef;
}

export interface JointConfigItem {
  id: string;
  axis: 'x' | 'y' | 'z';
  limits: [number | string, number | string] | null;
  constraint?: JointConstraintRule;
  constraints?: JointConstraintRule[];
}

export interface CollisionConfig {
  /** 파츠 간 실시간 물리 충돌(BVH) 정지 활성화 여부 */
  enabled: boolean;
  /** 인접 부모-자식 관절 쌍은 단일 축 limits로 제어하고 BVH 검사에서 제외 */
  ignoreAdjacentPairs: boolean;
  /** 초기 기본 자세(0°)에서 이미 맞닿아 있는 미세 겹침 삼각형 자동 마스킹 */
  autoMaskHingeSeam: boolean;
  /** 큰 각도 이동 시 중간 관통 방지를 위한 스위프 검사 간격(도) */
  sweepStepDeg: number;
  /** 충돌 접촉 임계 각도를 찾기 위한 이진 탐색 반복 횟수 */
  binarySearchSteps: number;
  /** 충돌 감지 후 시각적 겹침 방지를 위한 안전 여유각(도) */
  safetyMarginDeg: number;
  /** 상호 회전 제한이 있을 때 타 축 함께 밀어낼지 여부 */
  cascadingAutoClamp: boolean;
  /** 기본 각도 제한(limits) 도달 시 조인트 링 색상 */
  limitReachColor: string;
  /** 물리 파츠 접촉(BVH 충돌) 정지 시 조인트 링 색상 */
  collisionStopColor: string;
  /** 물리 충돌 검사 대상 비인접 파츠 쌍 목록 */
  pairs?: [string, string][];
}

export const DEFAULT_COLLISION_CONFIG: CollisionConfig = {
  enabled: true,
  ignoreAdjacentPairs: true,
  autoMaskHingeSeam: true,
  sweepStepDeg: 2.0,
  binarySearchSteps: 8,
  safetyMarginDeg: 0.3,
  cascadingAutoClamp: true,
  limitReachColor: 'var(--color-status-error)',
  collisionStopColor: 'var(--color-status-warn)',
  pairs: [
    ['arm_frame_joint', 'lower_joint'],
    ['arm_frame_joint', 'base_joint'],
    ['arm_pipe_joint', 'lower_joint'],
    ['arm_pipe_joint', 'base_joint'],
    ['arm_pipe_joint', 'upper_joint'],
    ['hand_joint', 'lower_joint'],
    ['hand_joint', 'base_joint'],
    ['hand_joint', 'upper_joint'],
    ['hand_joint', 'arm_frame_joint'],
    ['upper_joint', 'base_joint']
  ]
};

export interface LedConfig {
  enabled: boolean;
  color?: string;
  offColor?: string;
  emissiveIntensity: number;
  minIntensity: number;
  blinkPeriod: number;
  blinkMode: 'smooth' | 'step';
}

export const DEFAULT_LED_CONFIG: LedConfig = {
  enabled: true,
  color: "var(--color-doosan-secondary)",
  offColor: "var(--color-led-off)",
  emissiveIntensity: 1.0,
  minIntensity: 0.2,
  blinkPeriod: 1.0,
  blinkMode: 'smooth'
};

// ============================================================================
// [물리 충돌 엔진] 로컬 삼각형 BVH + 정확한 OBB 변환 + 양방향 삼각형 교차 검사
// ============================================================================
interface BVHNode {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  left: number;
  right: number;
  triStart: number;
  triCount: number;
}

class PartCollisionCollider {
  public jointId: string;
  public jointObj: THREE.Object3D;
  public localBox = new THREE.Box3();
  public localOBB = new OBB();
  public worldOBB = new OBB();

  public triVertices: Float32Array;
  public triIndices: Uint32Array;
  public nodes: BVHNode[] = [];
  public triangleCount = 0;

  private invJointMatrix = new THREE.Matrix4();
  private meshToJointMatrix = new THREE.Matrix4();
  private tempVecA = new THREE.Vector3();
  private tempVecB = new THREE.Vector3();
  private tempVecC = new THREE.Vector3();

  constructor(jointId: string, jointObj: THREE.Object3D, meshes: THREE.Mesh[]) {
    this.jointId = jointId;
    this.jointObj = jointObj;

    jointObj.updateWorldMatrix(true, false);
    this.invJointMatrix.copy(jointObj.matrixWorld).invert();

    let totalTriCount = 0;
    for (const mesh of meshes) {
      const geo = mesh.geometry;
      if (!geo || !geo.attributes.position) continue;
      totalTriCount += geo.index ? Math.floor(geo.index.count / 3) : Math.floor(geo.attributes.position.count / 3);
    }
    const stride = Math.max(1, Math.ceil(totalTriCount / 60000));

    const rawTris: number[] = [];
    this.localBox.makeEmpty();

    for (const mesh of meshes) {
      const geo = mesh.geometry;
      if (!geo || !geo.attributes.position) continue;
      mesh.updateWorldMatrix(true, false);
      this.meshToJointMatrix.multiplyMatrices(this.invJointMatrix, mesh.matrixWorld);

      const pos = geo.attributes.position;
      const index = geo.index;
      const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

      for (let t = 0; t < triCount; t += stride) {
        const i0 = index ? index.getX(t * 3) : t * 3;
        const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

        this.tempVecA.fromBufferAttribute(pos, i0).applyMatrix4(this.meshToJointMatrix);
        this.tempVecB.fromBufferAttribute(pos, i1).applyMatrix4(this.meshToJointMatrix);
        this.tempVecC.fromBufferAttribute(pos, i2).applyMatrix4(this.meshToJointMatrix);

        rawTris.push(
          this.tempVecA.x, this.tempVecA.y, this.tempVecA.z,
          this.tempVecB.x, this.tempVecB.y, this.tempVecB.z,
          this.tempVecC.x, this.tempVecC.y, this.tempVecC.z
        );
        this.localBox.expandByPoint(this.tempVecA);
        this.localBox.expandByPoint(this.tempVecB);
        this.localBox.expandByPoint(this.tempVecC);
      }
    }

    this.triVertices = new Float32Array(rawTris);
    const numTris = this.triVertices.length / 9;
    this.triangleCount = numTris;
    this.triIndices = new Uint32Array(numTris);
    for (let i = 0; i < numTris; i++) this.triIndices[i] = i;

    if (!this.localBox.isEmpty()) {
      this.localOBB.fromBox3(this.localBox);
    }
    if (numTris > 0) {
      this.buildBVH(0, numTris);
    }
  }

  public updateWorldOBB(): void {
    const m = this.jointObj.matrixWorld;
    const e = m.elements;
    const sx = Math.hypot(e[0], e[1], e[2]);
    const sy = Math.hypot(e[4], e[5], e[6]);
    const sz = Math.hypot(e[8], e[9], e[10]);

    this.worldOBB.center.copy(this.localOBB.center).applyMatrix4(m);
    this.worldOBB.halfSize.set(
      this.localOBB.halfSize.x * sx,
      this.localOBB.halfSize.y * sy,
      this.localOBB.halfSize.z * sz
    );

    const invSx = sx > 1e-8 ? 1.0 / sx : 0.0;
    const invSy = sy > 1e-8 ? 1.0 / sy : 0.0;
    const invSz = sz > 1e-8 ? 1.0 / sz : 0.0;
    this.worldOBB.rotation.set(
      e[0] * invSx, e[4] * invSy, e[8] * invSz,
      e[1] * invSx, e[5] * invSy, e[9] * invSz,
      e[2] * invSx, e[6] * invSy, e[10] * invSz
    );
  }

  private buildBVH(start: number, count: number): number {
    const nodeIdx = this.nodes.length;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let i = start; i < start + count; i++) {
      const base = this.triIndices[i] * 9;
      for (let v = 0; v < 9; v += 3) {
        const x = this.triVertices[base + v];
        const y = this.triVertices[base + v + 1];
        const z = this.triVertices[base + v + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
    }

    const node: BVHNode = {
      minX, minY, minZ, maxX, maxY, maxZ,
      left: -1, right: -1,
      triStart: start, triCount: count
    };
    this.nodes.push(node);

    if (count <= 6) return nodeIdx;

    const extX = maxX - minX;
    const extY = maxY - minY;
    const extZ = maxZ - minZ;
    const axis = extX >= extY && extX >= extZ ? 0 : (extY >= extZ ? 1 : 2);
    const splitPos = axis === 0 ? (minX + maxX) * 0.5 : (axis === 1 ? (minY + maxY) * 0.5 : (minZ + maxZ) * 0.5);

    let mid = start;
    for (let i = start; i < start + count; i++) {
      const base = this.triIndices[i] * 9;
      const centroid = (this.triVertices[base + axis] + this.triVertices[base + 3 + axis] + this.triVertices[base + 6 + axis]) / 3;
      if (centroid < splitPos) {
        const tmp = this.triIndices[i];
        this.triIndices[i] = this.triIndices[mid];
        this.triIndices[mid] = tmp;
        mid++;
      }
    }

    if (mid === start || mid === start + count) {
      mid = start + (count >> 1);
    }

    node.left = this.buildBVH(start, mid - start);
    node.right = this.buildBVH(mid, start + count - mid);
    return nodeIdx;
  }

  public dispose(): void {
    this.nodes = [];
  }
}

function segmentIntersectsTriangle(
  sx: number, sy: number, sz: number,
  ex: number, ey: number, ez: number,
  v0x: number, v0y: number, v0z: number,
  e1x: number, e1y: number, e1z: number,
  e2x: number, e2y: number, e2z: number
): boolean {
  const dx = ex - sx, dy = ey - sy, dz = ez - sz;
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-10) return false;

  const invDet = 1.0 / det;
  const tx = sx - v0x, ty = sy - v0y, tz = sz - v0z;
  const u = (tx * px + ty * py + tz * pz) * invDet;
  if (u < -1e-6 || u > 1.0 + 1e-6) return false;

  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * invDet;
  if (v < -1e-6 || u + v > 1.0 + 1e-6) return false;

  const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
  return t >= -1e-6 && t <= 1.0 + 1e-6;
}

function trianglesIntersect(
  ax0: number, ay0: number, az0: number,
  ax1: number, ay1: number, az1: number,
  ax2: number, ay2: number, az2: number,
  bx0: number, by0: number, bz0: number,
  bx1: number, by1: number, bz1: number,
  bx2: number, by2: number, bz2: number
): boolean {
  const e1x = ax1 - ax0, e1y = ay1 - ay0, e1z = az1 - az0;
  const e2x = ax2 - ax0, e2y = ay2 - ay0, e2z = az2 - az0;
  const nax = e1y * e2z - e1z * e2y;
  const nay = e1z * e2x - e1x * e2z;
  const naz = e1x * e2y - e1y * e2x;
  if (nax * nax + nay * nay + naz * naz < 1e-14) return false;

  const db0 = (bx0 - ax0) * nax + (by0 - ay0) * nay + (bz0 - az0) * naz;
  const db1 = (bx1 - ax0) * nax + (by1 - ay0) * nay + (bz1 - az0) * naz;
  const db2 = (bx2 - ax0) * nax + (by2 - ay0) * nay + (bz2 - az0) * naz;
  if ((db0 > 1e-7 && db1 > 1e-7 && db2 > 1e-7) || (db0 < -1e-7 && db1 < -1e-7 && db2 < -1e-7)) return false;

  const f1x = bx1 - bx0, f1y = by1 - by0, f1z = bz1 - bz0;
  const f2x = bx2 - bx0, f2y = by2 - by0, f2z = bz2 - bz0;
  const nbx = f1y * f2z - f1z * f2y;
  const nby = f1z * f2x - f1x * f2z;
  const nbz = f1x * f2y - f1y * f2x;
  if (nbx * nbx + nby * nby + nbz * nbz < 1e-14) return false;

  const da0 = (ax0 - bx0) * nbx + (ay0 - by0) * nby + (az0 - bz0) * nbz;
  const da1 = (ax1 - bx0) * nbx + (ay1 - by0) * nby + (az1 - bz0) * nbz;
  const da2 = (ax2 - bx0) * nbx + (ay2 - by0) * nby + (az2 - bz0) * nbz;
  if ((da0 > 1e-7 && da1 > 1e-7 && da2 > 1e-7) || (da0 < -1e-7 && da1 < -1e-7 && da2 < -1e-7)) return false;

  if (!((db0 > 1e-7 && db1 > 1e-7) || (db0 < -1e-7 && db1 < -1e-7))) {
    if (segmentIntersectsTriangle(bx0, by0, bz0, bx1, by1, bz1, ax0, ay0, az0, e1x, e1y, e1z, e2x, e2y, e2z)) return true;
  }
  if (!((db1 > 1e-7 && db2 > 1e-7) || (db1 < -1e-7 && db2 < -1e-7))) {
    if (segmentIntersectsTriangle(bx1, by1, bz1, bx2, by2, bz2, ax0, ay0, az0, e1x, e1y, e1z, e2x, e2y, e2z)) return true;
  }
  if (!((db2 > 1e-7 && db0 > 1e-7) || (db2 < -1e-7 && db0 < -1e-7))) {
    if (segmentIntersectsTriangle(bx2, by2, bz2, bx0, by0, bz0, ax0, ay0, az0, e1x, e1y, e1z, e2x, e2y, e2z)) return true;
  }

  if (!((da0 > 1e-7 && da1 > 1e-7) || (da0 < -1e-7 && da1 < -1e-7))) {
    if (segmentIntersectsTriangle(ax0, ay0, az0, ax1, ay1, az1, bx0, by0, bz0, f1x, f1y, f1z, f2x, f2y, f2z)) return true;
  }
  if (!((da1 > 1e-7 && da2 > 1e-7) || (da1 < -1e-7 && da2 < -1e-7))) {
    if (segmentIntersectsTriangle(ax1, ay1, az1, ax2, ay2, az2, bx0, by0, bz0, f1x, f1y, f1z, f2x, f2y, f2z)) return true;
  }
  if (!((da2 > 1e-7 && da0 > 1e-7) || (da2 < -1e-7 && da0 < -1e-7))) {
    if (segmentIntersectsTriangle(ax2, ay2, az2, ax0, ay0, az0, bx0, by0, bz0, f1x, f1y, f1z, f2x, f2y, f2z)) return true;
  }

  return false;
}

/**
 * GC(가비지 컬렉션) 0바이트 고성능 실시간 베지어 튜브 클래스
 * rootModel(gltf.scene) 로컬 좌표계에서 연산하여 블렌더 단위(m) 반지름과 1:1 매칭됨
 */
class HighPerfDynamicHose {
  private rootModel: THREE.Object3D;
  private anchorStart: THREE.Object3D;
  private anchorEnd: THREE.Object3D;
  public mesh: THREE.Mesh;
  private geometry: THREE.BufferGeometry;
  private curve: THREE.CubicBezierCurve3;

  private tubularSegments: number;
  private radius: number;
  private radialSegments: number;
  private tension: number;
  private startTension: number;
  private endTension: number;

  private localAxisStart = new THREE.Vector3(0, 1, 0);
  private localAxisEnd = new THREE.Vector3(0, 1, 0);
  private localRefAxis = new THREE.Vector3(1, 0, 0);

  private posAttr: THREE.BufferAttribute;
  private normAttr: THREE.BufferAttribute;
  private posArray: Float32Array;
  private normArray: Float32Array;

  private cosTable: Float32Array;
  private sinTable: Float32Array;

  private tangents: THREE.Vector3[];
  private normals: THREE.Vector3[];
  private binormals: THREE.Vector3[];

  // 재사용 행렬 및 벡터 (메모리 할당 방지)
  private invRootMatrix = new THREE.Matrix4();
  private relMatrixStart = new THREE.Matrix4();
  private relMatrixEnd = new THREE.Matrix4();
  private vStart = new THREE.Vector3();
  private vEnd = new THREE.Vector3();
  private dirStart = new THREE.Vector3();
  private dirEnd = new THREE.Vector3();
  private refStart = new THREE.Vector3();
  private pCurr = new THREE.Vector3();
  private rotAxis = new THREE.Vector3();

  constructor(options: {
    name: string;
    rootModel: THREE.Object3D;
    anchorStart: THREE.Object3D;
    anchorEnd: THREE.Object3D;
    material: THREE.Material;
    radius?: number;
    tubularSegments?: number;
    radialSegments?: number;
    tension?: number;
    startTension?: number;
    endTension?: number;
  }) {
    this.rootModel = options.rootModel;
    this.anchorStart = options.anchorStart;
    this.anchorEnd = options.anchorEnd;
    this.radius = options.radius ?? 0.04;
    this.tubularSegments = options.tubularSegments ?? 32;
    this.radialSegments = options.radialSegments ?? 16;
    this.tension = options.tension ?? 0.45;
    this.startTension = options.startTension ?? this.tension;
    this.endTension = options.endTension ?? this.tension;

    this.curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3()
    );

    const pointCount = this.tubularSegments + 1;
    this.tangents = Array.from({ length: pointCount }, () => new THREE.Vector3());
    this.normals = Array.from({ length: pointCount }, () => new THREE.Vector3());
    this.binormals = Array.from({ length: pointCount }, () => new THREE.Vector3());

    this.cosTable = new Float32Array(this.radialSegments + 1);
    this.sinTable = new Float32Array(this.radialSegments + 1);
    for (let j = 0; j <= this.radialSegments; j++) {
      const v = (j / this.radialSegments) * Math.PI * 2;
      this.cosTable[j] = -Math.cos(v);
      this.sinTable[j] = Math.sin(v);
    }

    this.updateCurveControlPoints();

    // 최초 1회만 TubeGeometry를 생성하여 인덱스 및 UV 구조 확보
    this.geometry = new THREE.TubeGeometry(
      this.curve,
      this.tubularSegments,
      this.radius,
      this.radialSegments,
      false
    );

    this.posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    this.normAttr = this.geometry.attributes.normal as THREE.BufferAttribute;
    this.posArray = this.posAttr.array as Float32Array;
    this.normArray = this.normAttr.array as Float32Array;

    this.mesh = new THREE.Mesh(this.geometry, options.material);
    this.mesh.name = options.name;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;

    // 첫 프레임 정점 정렬 수행
    this.update();
  }

  private updateCurveControlPoints(): void {
    // 앵커들의 부모 계층만 국소적으로 월드 행렬 갱신 (전체 씬 그래프 순회 방지 - CPU 최적화)
    this.rootModel.updateWorldMatrix(true, false);
    this.anchorStart.updateWorldMatrix(true, false);
    this.anchorEnd.updateWorldMatrix(true, false);

    // rootModel(gltf.scene) 기준 로컬 변환 행렬 계산
    this.invRootMatrix.copy(this.rootModel.matrixWorld).invert();
    this.relMatrixStart.multiplyMatrices(this.invRootMatrix, this.anchorStart.matrixWorld);
    this.relMatrixEnd.multiplyMatrices(this.invRootMatrix, this.anchorEnd.matrixWorld);

    this.vStart.setFromMatrixPosition(this.relMatrixStart);
    this.vEnd.setFromMatrixPosition(this.relMatrixEnd);

    this.dirStart.copy(this.localAxisStart).transformDirection(this.relMatrixStart);
    this.dirEnd.copy(this.localAxisEnd).transformDirection(this.relMatrixEnd);

    // 시작 앵커와 함께 회전하는 기준 축 (튜브 비틀림 스냅 현상 원천 방지)
    this.refStart.copy(this.localRefAxis).transformDirection(this.relMatrixStart);

    const dist = this.vStart.distanceTo(this.vEnd);
    const handleLengthStart = Math.max(dist * this.startTension, this.radius * 0.5);
    const handleLengthEnd = Math.max(dist * this.endTension, this.radius * 0.5);

    this.curve.v0.copy(this.vStart);
    this.curve.v1.copy(this.vStart).addScaledVector(this.dirStart, handleLengthStart);
    this.curve.v2.copy(this.vEnd).addScaledVector(this.dirEnd, handleLengthEnd);
    this.curve.v3.copy(this.vEnd);
  }

  private computeFrames(): void {
    const segments = this.tubularSegments;

    for (let i = 0; i <= segments; i++) {
      this.curve.getTangentAt(i / segments, this.tangents[i]);
    }

    // 앵커의 로컬 기준 축을 사용해 첫 세그먼트 Normal 결정 (연속성 보장)
    const t0 = this.tangents[0];
    this.normals[0].crossVectors(t0, this.refStart);
    if (this.normals[0].lengthSq() < 1e-6) {
      this.refStart.set(0, 1, 0);
      if (Math.abs(t0.y) > 0.9) this.refStart.set(1, 0, 0);
      this.normals[0].crossVectors(t0, this.refStart);
    }
    this.normals[0].normalize();
    this.binormals[0].crossVectors(t0, this.normals[0]).normalize();

    // Parallel Transport Frame (Bishop Frame) 전파
    for (let i = 1; i <= segments; i++) {
      const prevT = this.tangents[i - 1];
      const currT = this.tangents[i];

      this.rotAxis.crossVectors(prevT, currT);
      const axisLen = this.rotAxis.length();

      if (axisLen > 1e-6) {
        this.rotAxis.multiplyScalar(1 / axisLen);
        const dot = THREE.MathUtils.clamp(prevT.dot(currT), -1, 1);
        const theta = Math.acos(dot);
        this.normals[i].copy(this.normals[i - 1]).applyAxisAngle(this.rotAxis, theta);
      } else {
        this.normals[i].copy(this.normals[i - 1]);
      }

      this.binormals[i].crossVectors(currT, this.normals[i]).normalize();
    }
  }

  public update(): void {
    this.updateCurveControlPoints();
    this.computeFrames();

    const segments = this.tubularSegments;
    const radial = this.radialSegments;
    const radius = this.radius;

    let ptr = 0;

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      this.curve.getPointAt(u, this.pCurr);

      const Nx = this.normals[i].x;
      const Ny = this.normals[i].y;
      const Nz = this.normals[i].z;

      const Bx = this.binormals[i].x;
      const By = this.binormals[i].y;
      const Bz = this.binormals[i].z;

      for (let j = 0; j <= radial; j++) {
        const cos = this.cosTable[j];
        const sin = this.sinTable[j];

        let nx = cos * Nx + sin * Bx;
        let ny = cos * Ny + sin * By;
        let nz = cos * Nz + sin * Bz;

        const invLen = 1 / Math.hypot(nx, ny, nz);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        this.normArray[ptr] = nx;
        this.normArray[ptr + 1] = ny;
        this.normArray[ptr + 2] = nz;

        this.posArray[ptr] = this.pCurr.x + radius * nx;
        this.posArray[ptr + 1] = this.pCurr.y + radius * ny;
        this.posArray[ptr + 2] = this.pCurr.z + radius * nz;

        ptr += 3;
      }
    }

    this.posAttr.needsUpdate = true;
    this.normAttr.needsUpdate = true;
  }

  public dispose(): void {
    if (this.geometry) this.geometry.dispose();
    if (this.mesh) {
      if (Array.isArray(this.mesh.material)) {
        this.mesh.material.forEach(m => m.dispose());
      } else if (this.mesh.material) {
        this.mesh.material.dispose();
      }
    }
  }
}

/**
 * 슬라이더-크랭크 / 텔레스코픽 유압 피스톤 동축 추적 링크
 */
class DynamicPistonLink {
  public readonly id: string;
  private readonly anchorA: THREE.Object3D;
  private readonly anchorB: THREE.Object3D;
  private readonly restQuatA = new THREE.Quaternion();
  private readonly restQuatB = new THREE.Quaternion();
  private readonly restDirA = new THREE.Vector3();
  private readonly restDirB = new THREE.Vector3();
  private readonly valid: boolean;

  private readonly _worldPosA = new THREE.Vector3();
  private readonly _worldPosB = new THREE.Vector3();
  private readonly _invParent = new THREE.Matrix4();
  private readonly _targetLocal = new THREE.Vector3();
  private readonly _currDir = new THREE.Vector3();
  private readonly _deltaQuat = new THREE.Quaternion();

  constructor(options: { id: string; anchorA: THREE.Object3D; anchorB: THREE.Object3D }) {
    this.id = options.id;
    this.anchorA = options.anchorA;
    this.anchorB = options.anchorB;

    const parentA = this.anchorA.parent;
    const parentB = this.anchorB.parent;
    if (!parentA || !parentB) {
      this.valid = false;
      return;
    }

    parentA.updateWorldMatrix(true, false);
    parentB.updateWorldMatrix(true, false);

    this.restQuatA.copy(this.anchorA.quaternion);
    this.restQuatB.copy(this.anchorB.quaternion);

    this._worldPosA.copy(this.anchorA.position).applyMatrix4(parentA.matrixWorld);
    this._worldPosB.copy(this.anchorB.position).applyMatrix4(parentB.matrixWorld);

    this._invParent.copy(parentA.matrixWorld).invert();
    this._targetLocal.copy(this._worldPosB).applyMatrix4(this._invParent);
    this.restDirA.subVectors(this._targetLocal, this.anchorA.position);

    this._invParent.copy(parentB.matrixWorld).invert();
    this._targetLocal.copy(this._worldPosA).applyMatrix4(this._invParent);
    this.restDirB.subVectors(this._targetLocal, this.anchorB.position);

    if (this.restDirA.lengthSq() < 1e-10 || this.restDirB.lengthSq() < 1e-10) {
      this.valid = false;
      return;
    }

    this.restDirA.normalize();
    this.restDirB.normalize();
    this.valid = true;
  }

  public update(): void {
    if (!this.valid) return;
    const parentA = this.anchorA.parent;
    const parentB = this.anchorB.parent;
    if (!parentA || !parentB) return;

    parentA.updateWorldMatrix(true, false);
    parentB.updateWorldMatrix(true, false);

    this._worldPosA.copy(this.anchorA.position).applyMatrix4(parentA.matrixWorld);
    this._worldPosB.copy(this.anchorB.position).applyMatrix4(parentB.matrixWorld);

    this._invParent.copy(parentA.matrixWorld).invert();
    this._targetLocal.copy(this._worldPosB).applyMatrix4(this._invParent);
    this._currDir.subVectors(this._targetLocal, this.anchorA.position);
    if (this._currDir.lengthSq() > 1e-10) {
      this._currDir.normalize();
      this._deltaQuat.setFromUnitVectors(this.restDirA, this._currDir);
      this.anchorA.quaternion.copy(this._deltaQuat).multiply(this.restQuatA);
      this.anchorA.updateMatrixWorld(true);
    }

    this._invParent.copy(parentB.matrixWorld).invert();
    this._targetLocal.copy(this._worldPosA).applyMatrix4(this._invParent);
    this._currDir.subVectors(this._targetLocal, this.anchorB.position);
    if (this._currDir.lengthSq() > 1e-10) {
      this._currDir.normalize();
      this._deltaQuat.setFromUnitVectors(this.restDirB, this._currDir);
      this.anchorB.quaternion.copy(this._deltaQuat).multiply(this.restQuatB);
      this.anchorB.updateMatrixWorld(true);
    }
  }
}

const contactShadowHorizontalBlurShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    hStep: { value: new THREE.Vector4(0.15 / 256.0, 1.2 / 256.0, 2.3 / 256.0, 3.5 / 256.0) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec4 hStep;
    varying vec2 vUv;

    float blurChannelX(float stepX, int ch) {
      if (stepX <= 0.00001) {
        vec4 c = texture2D(tDiffuse, vUv);
        return ch == 0 ? c.r : (ch == 1 ? c.g : (ch == 2 ? c.b : c.a));
      }
      float s0 = ch == 0 ? texture2D(tDiffuse, vUv).r
               : (ch == 1 ? texture2D(tDiffuse, vUv).g
               : (ch == 2 ? texture2D(tDiffuse, vUv).b
               : texture2D(tDiffuse, vUv).a));
      float sum = s0 * 0.25604;

      vec2 uv1p = vec2(vUv.x + stepX, vUv.y);
      vec2 uv1m = vec2(vUv.x - stepX, vUv.y);
      vec2 uv2p = vec2(vUv.x + 2.0 * stepX, vUv.y);
      vec2 uv2m = vec2(vUv.x - 2.0 * stepX, vUv.y);
      vec2 uv3p = vec2(vUv.x + 3.0 * stepX, vUv.y);
      vec2 uv3m = vec2(vUv.x - 3.0 * stepX, vUv.y);

      if (ch == 0) {
        sum += (texture2D(tDiffuse, uv1p).r + texture2D(tDiffuse, uv1m).r) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).r + texture2D(tDiffuse, uv2m).r) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).r + texture2D(tDiffuse, uv3m).r) * 0.04414;
      } else if (ch == 1) {
        sum += (texture2D(tDiffuse, uv1p).g + texture2D(tDiffuse, uv1m).g) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).g + texture2D(tDiffuse, uv2m).g) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).g + texture2D(tDiffuse, uv3m).g) * 0.04414;
      } else if (ch == 2) {
        sum += (texture2D(tDiffuse, uv1p).b + texture2D(tDiffuse, uv1m).b) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).b + texture2D(tDiffuse, uv2m).b) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).b + texture2D(tDiffuse, uv3m).b) * 0.04414;
      } else {
        sum += (texture2D(tDiffuse, uv1p).a + texture2D(tDiffuse, uv1m).a) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).a + texture2D(tDiffuse, uv2m).a) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).a + texture2D(tDiffuse, uv3m).a) * 0.04414;
      }
      return sum;
    }

    void main() {
      float r = blurChannelX(hStep.x, 0);
      float g = blurChannelX(hStep.y, 1);
      float b = blurChannelX(hStep.z, 2);
      float a = blurChannelX(hStep.w, 3);
      gl_FragColor = vec4(r, g, b, a);
    }
  `
};

const contactShadowVerticalBlurShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    vStep: { value: new THREE.Vector4(0.15 / 256.0, 1.2 / 256.0, 2.3 / 256.0, 3.5 / 256.0) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec4 vStep;
    varying vec2 vUv;

    float blurChannelY(float stepY, int ch) {
      if (stepY <= 0.00001) {
        vec4 c = texture2D(tDiffuse, vUv);
        return ch == 0 ? c.r : (ch == 1 ? c.g : (ch == 2 ? c.b : c.a));
      }
      float s0 = ch == 0 ? texture2D(tDiffuse, vUv).r
               : (ch == 1 ? texture2D(tDiffuse, vUv).g
               : (ch == 2 ? texture2D(tDiffuse, vUv).b
               : texture2D(tDiffuse, vUv).a));
      float sum = s0 * 0.25604;

      vec2 uv1p = vec2(vUv.x, vUv.y + stepY);
      vec2 uv1m = vec2(vUv.x, vUv.y - stepY);
      vec2 uv2p = vec2(vUv.x, vUv.y + 2.0 * stepY);
      vec2 uv2m = vec2(vUv.x, vUv.y - 2.0 * stepY);
      vec2 uv3p = vec2(vUv.x, vUv.y + 3.0 * stepY);
      vec2 uv3m = vec2(vUv.x, vUv.y - 3.0 * stepY);

      if (ch == 0) {
        sum += (texture2D(tDiffuse, uv1p).r + texture2D(tDiffuse, uv1m).r) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).r + texture2D(tDiffuse, uv2m).r) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).r + texture2D(tDiffuse, uv3m).r) * 0.04414;
      } else if (ch == 1) {
        sum += (texture2D(tDiffuse, uv1p).g + texture2D(tDiffuse, uv1m).g) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).g + texture2D(tDiffuse, uv2m).g) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).g + texture2D(tDiffuse, uv3m).g) * 0.04414;
      } else if (ch == 2) {
        sum += (texture2D(tDiffuse, uv1p).b + texture2D(tDiffuse, uv1m).b) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).b + texture2D(tDiffuse, uv2m).b) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).b + texture2D(tDiffuse, uv3m).b) * 0.04414;
      } else {
        sum += (texture2D(tDiffuse, uv1p).a + texture2D(tDiffuse, uv1m).a) * 0.21062;
        sum += (texture2D(tDiffuse, uv2p).a + texture2D(tDiffuse, uv2m).a) * 0.11722;
        sum += (texture2D(tDiffuse, uv3p).a + texture2D(tDiffuse, uv3m).a) * 0.04414;
      }
      return sum;
    }

    void main() {
      float r = blurChannelY(vStep.x, 0);
      float g = blurChannelY(vStep.y, 1);
      float b = blurChannelY(vStep.z, 2);
      float a = blurChannelY(vStep.w, 3);
      gl_FragColor = vec4(r, g, b, a);
    }
  `
};

class ContactShadowFloor {
  public group = new THREE.Group();
  public cubeMesh: THREE.Mesh;
  public fillPlane: THREE.Mesh;
  public shadowPlane: THREE.Mesh;
  private blurPlane: THREE.Mesh;
  private blurCamera: THREE.OrthographicCamera;
  private shadowCamera: THREE.OrthographicCamera;
  private renderTarget: THREE.WebGLRenderTarget;
  private renderTargetBlur: THREE.WebGLRenderTarget;
  private depthMaterial: THREE.MeshDepthMaterial;
  private horizontalBlurMaterial: THREE.ShaderMaterial;
  private verticalBlurMaterial: THREE.ShaderMaterial;

  private blurBands: THREE.Vector4;
  private shadowOpacity: number;
  private resolvedShadowFar: number;
  public planeSize: number;

  constructor(config: any, autoShadowFar = 0, renderer?: THREE.WebGLRenderer) {
    const radius = Number(config.radius ?? 2.5);
    const size = radius * 2;
    this.planeSize = size;

    const shadowRadius = Number(config.shadow_radius ?? 0) > 0 ? Number(config.shadow_radius) : radius;
    const offsetX = Number(config.shadow_offset_x ?? 0);
    const offsetZ = Number(config.shadow_offset_z ?? 0);
    const configuredShadowFar = Number(config.shadow_far ?? 0);
    this.resolvedShadowFar = configuredShadowFar > 0
      ? configuredShadowFar
      : (autoShadowFar > 0 ? autoShadowFar : 1.0);

    const fallbackBlur = Number(config.shadow_blur ?? 0.5);
    const blurMin = Math.max(0, Number(config.shadow_blur_min ?? fallbackBlur));
    const blurMax = Math.max(blurMin, Number(config.shadow_blur_max ?? Math.max(fallbackBlur, 3.5)));
    // 4-Band 연속 블러 반경: Band0(바닥 밀착=blurMin) -> Band1 -> Band2 -> Band3(최대 높이=blurMax)
    this.blurBands = new THREE.Vector4(
      blurMin,
      blurMin + (blurMax - blurMin) * (1 / 3),
      blurMin + (blurMax - blurMin) * (2 / 3),
      blurMax
    );
    const shadowFalloff = Math.max(0.01, Number(config.shadow_falloff ?? 2.2));
    const blurFalloff = Math.max(0.01, Number(config.shadow_blur_falloff ?? 1.5));

    const darkness = Number(config.shadow_darkness ?? 1.0);
    this.shadowOpacity = Number(config.shadow_opacity ?? 1.0);
    const planeColor = resolveCssColor(config.plane_color, 'var(--color-doosan-bg)');
    const planeOpacity = Number(config.plane_opacity ?? 1.0);

    const RT_SIZE = Math.max(128, Number(config.rt_size ?? 1024));
    const supportsHalfFloat = !!(
      renderer &&
      renderer.capabilities.isWebGL2 &&
      (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))
    );
    const rtType = supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    this.renderTarget = new THREE.WebGLRenderTarget(RT_SIZE, RT_SIZE, {
      type: rtType,
      depthBuffer: true,
      stencilBuffer: false
    });
    this.renderTarget.texture.generateMipmaps = false;

    this.renderTargetBlur = new THREE.WebGLRenderTarget(RT_SIZE, RT_SIZE, {
      type: rtType,
      depthBuffer: false,
      stencilBuffer: false
    });
    this.renderTargetBlur.texture.generateMipmaps = false;

    // 1. BVH 물리 충돌용 Cube (화면 미출력, visible = false)
    const cubeThickness = 0.04;
    const cubeGeo = new THREE.BoxGeometry(size, cubeThickness, size);
    cubeGeo.translate(0, -cubeThickness * 0.5, 0);

    const cubeMat = new THREE.MeshBasicMaterial({ visible: false });
    this.cubeMesh = new THREE.Mesh(cubeGeo, cubeMat);
    this.cubeMesh.name = 'base_plate_cube';
    this.cubeMesh.visible = false;
    this.cubeMesh.castShadow = false;
    this.cubeMesh.receiveShadow = false;
    this.group.add(this.cubeMesh);

    // 2. 바닥 평면 지오메트리 (원형 CircleGeometry + rotateX(Math.PI / 2))
    const fillGeometry = new THREE.CircleGeometry(radius, 64).rotateX(Math.PI / 2);

    // 2-1. 바닥 색상 채움 평면 (fillPlane) — FrontSide 단면, 바닥 아래 시야 자동 투명화
    const fillPlaneMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(planeColor),
      opacity: planeOpacity,
      transparent: planeOpacity < 1.0,
      depthWrite: false,
      side: THREE.FrontSide
    });
    this.fillPlane = new THREE.Mesh(fillGeometry, fillPlaneMat);
    this.fillPlane.name = 'base_plate_fill';
    this.fillPlane.rotateX(Math.PI);
    this.fillPlane.position.y = -0.0001;
    this.fillPlane.renderOrder = 0;
    this.fillPlane.castShadow = false;
    this.fillPlane.receiveShadow = false;
    this.group.add(this.fillPlane);

    // 2-2. Contact Shadow 텍스처 수용 평면 (4-Band R+G+B+A 연속 합성 후 darkness & shadow_opacity 적용)
    const shadowGeometry = (shadowRadius === radius && offsetX === 0 && offsetZ === 0)
      ? fillGeometry
      : new THREE.CircleGeometry(shadowRadius, 64).rotateX(Math.PI / 2);

    const shadowPlaneMat = new THREE.ShaderMaterial({
      uniforms: {
        tShadow: { value: this.renderTarget.texture },
        uDarkness: { value: darkness },
        uShadowOpacity: { value: this.shadowOpacity }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tShadow;
        uniform float uDarkness;
        uniform float uShadowOpacity;
        varying vec2 vUv;
        void main() {
          vec4 s = texture2D(tShadow, vUv);
          float combined = (s.r + s.g + s.b + s.a) * uDarkness;
          float alpha = clamp(combined, 0.0, 1.0) * uShadowOpacity;
          gl_FragColor = vec4(0.0, 0.0, 0.0, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide
    });
    this.shadowPlane = new THREE.Mesh(shadowGeometry, shadowPlaneMat);
    this.shadowPlane.name = 'base_plate_shadow';
    this.shadowPlane.position.set(offsetX, 0, offsetZ);
    this.shadowPlane.scale.y = -1;
    this.shadowPlane.renderOrder = 1;
    this.shadowPlane.castShadow = false;
    this.shadowPlane.receiveShadow = false;
    this.group.add(this.shadowPlane);

    // 4. 가우시안 블러용 독립 단위 쿼드 및 카메라 (Near-plane 클리핑 원천 차단)
    this.blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
    this.blurPlane.visible = false;

    this.blurCamera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
    this.blurCamera.position.set(0, 0, 0.5);
    this.blurCamera.lookAt(0, 0, 0);

    // 5. 그림자 캡처용 Orthographic 카메라 (바닥 중심/오프셋에서 위(+Y)를 바라봄)
    this.shadowCamera = new THREE.OrthographicCamera(
      -shadowRadius,
      shadowRadius,
      shadowRadius,
      -shadowRadius,
      0,
      this.resolvedShadowFar
    );
    this.shadowCamera.position.set(offsetX, 0, offsetZ);
    this.shadowCamera.rotation.x = Math.PI / 2;
    this.group.add(this.shadowCamera);

    // 6. 거리 비례 4-Band (RGBA) DepthMaterial (중간~상공에서 blur_min 코어 완전 제거 + depthTest로 바닥 밀착 우선 보존)
    this.depthMaterial = new THREE.MeshDepthMaterial();
    this.depthMaterial.userData.shadowFalloff = { value: shadowFalloff };
    this.depthMaterial.userData.blurFalloff = { value: blurFalloff };
    this.depthMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.shadowFalloff = this.depthMaterial.userData.shadowFalloff;
      shader.uniforms.blurFalloff = this.depthMaterial.userData.blurFalloff;
      shader.fragmentShader = /* glsl */ `
        uniform float shadowFalloff;
        uniform float blurFalloff;
        ${shader.fragmentShader.replace(
          'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
          `float distNorm = clamp( fragCoordZ, 0.0, 1.0 );
          float baseAlpha = pow( max( 0.0, 1.0 - distNorm ), shadowFalloff );
          float blurT = clamp( pow( distNorm, blurFalloff ), 0.0, 1.0 );
          float s = blurT * 3.0;
          float w0 = max( 0.0, 1.0 - abs( s - 0.0 ) );
          float w1 = max( 0.0, 1.0 - abs( s - 1.0 ) );
          float w2 = max( 0.0, 1.0 - abs( s - 2.0 ) );
          float w3 = max( 0.0, 1.0 - abs( s - 3.0 ) );
          gl_FragColor = vec4( baseAlpha * w0, baseAlpha * w1, baseAlpha * w2, baseAlpha * w3 );`
        )}
      `;
    };
    this.depthMaterial.depthTest = true;
    this.depthMaterial.depthWrite = true;
    this.depthMaterial.transparent = false;
    this.depthMaterial.blending = THREE.NoBlending;
    this.depthMaterial.side = THREE.DoubleSide;

    // 7. 4-Band 독립 반경 수평/수직 블러 셰이더 머티리얼 (A 채널 보존을 위해 NoBlending 강제)
    this.horizontalBlurMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(contactShadowHorizontalBlurShader.uniforms),
      vertexShader: contactShadowHorizontalBlurShader.vertexShader,
      fragmentShader: contactShadowHorizontalBlurShader.fragmentShader,
      transparent: false,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false
    });

    this.verticalBlurMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(contactShadowVerticalBlurShader.uniforms),
      vertexShader: contactShadowVerticalBlurShader.vertexShader,
      fragmentShader: contactShadowVerticalBlurShader.fragmentShader,
      transparent: false,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false
    });
  }

  private blurShadow(renderer: THREE.WebGLRenderer, scale: number) {
    this.blurPlane.visible = true;
    const k = (scale * 1.25) / 256.0;

    // 수평 블러 (4-Band 독립 반경)
    this.blurPlane.material = this.horizontalBlurMaterial;
    this.horizontalBlurMaterial.uniforms.tDiffuse.value = this.renderTarget.texture;
    this.horizontalBlurMaterial.uniforms.hStep.value.set(
      this.blurBands.x * k,
      this.blurBands.y * k,
      this.blurBands.z * k,
      this.blurBands.w * k
    );

    renderer.setRenderTarget(this.renderTargetBlur);
    renderer.render(this.blurPlane, this.blurCamera);

    // 수직 블러 (4-Band 독립 반경)
    this.blurPlane.material = this.verticalBlurMaterial;
    this.verticalBlurMaterial.uniforms.tDiffuse.value = this.renderTargetBlur.texture;
    this.verticalBlurMaterial.uniforms.vStep.value.set(
      this.blurBands.x * k,
      this.blurBands.y * k,
      this.blurBands.z * k,
      this.blurBands.w * k
    );

    renderer.setRenderTarget(this.renderTarget);
    renderer.render(this.blurPlane, this.blurCamera);

    this.blurPlane.visible = false;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    modelGroup: THREE.Object3D,
    jointRings: Record<string, THREE.Mesh>
  ) {
    if (!renderer || !scene || !modelGroup) return;

    // 기준 shadowFar 유지 (수동 설정 또는 로드 시 1회 측정된 로봇 높이 기반) + 그룹 스케일 보정만 반영
    const scaleY = Math.max(0.001, this.group.scale.y);
    const targetFar = Math.max(0.25, this.resolvedShadowFar / scaleY);
    if (Math.abs(this.shadowCamera.far - targetFar) > 0.005) {
      this.shadowCamera.far = targetFar;
      this.shadowCamera.updateProjectionMatrix();
    }

    const initialBackground = scene.background;
    const initialClearAlpha = renderer.getClearAlpha();
    const initialClearColor = new THREE.Color();
    renderer.getClearColor(initialClearColor);
    const initialShadowAutoUpdate = renderer.shadowMap.autoUpdate;

    scene.background = null;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 0);

    this.cubeMesh.visible = false;
    this.fillPlane.visible = false;
    this.shadowPlane.visible = false;
    this.blurPlane.visible = false;

    const hiddenRings: THREE.Mesh[] = [];
    for (const key in jointRings) {
      if (jointRings[key] && jointRings[key].visible) {
        jointRings[key].visible = false;
        hiddenRings.push(jointRings[key]);
      }
    }

    scene.updateMatrixWorld(true);
    scene.overrideMaterial = this.depthMaterial;

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    renderer.render(scene, this.shadowCamera);

    scene.overrideMaterial = null;

    // 3단계 캐스케이드 가우시안 블러 (얇은 상공 파츠의 큰 blurMax에서도 고스팅/줄무늬 없이 매끄러운 확산)
    if (this.blurBands.x > 0 || this.blurBands.w > 0) {
      this.blurShadow(renderer, 0.28);
      this.blurShadow(renderer, 0.56);
      this.blurShadow(renderer, 0.90);
    }

    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(initialClearColor, initialClearAlpha);
    scene.background = initialBackground;
    renderer.shadowMap.autoUpdate = initialShadowAutoUpdate;

    this.cubeMesh.visible = false;
    this.fillPlane.visible = true;
    this.shadowPlane.visible = true;
    for (let i = 0; i < hiddenRings.length; i++) {
      hiddenRings[i].visible = true;
    }
  }

  public dispose() {
    this.renderTarget.dispose();
    this.renderTargetBlur.dispose();
    this.depthMaterial.dispose();
    this.horizontalBlurMaterial.dispose();
    this.verticalBlurMaterial.dispose();
    this.cubeMesh.geometry.dispose();
    if (Array.isArray(this.cubeMesh.material)) {
      this.cubeMesh.material.forEach(m => m.dispose());
    } else {
      this.cubeMesh.material.dispose();
    }
    this.fillPlane.geometry.dispose();
    if (Array.isArray(this.fillPlane.material)) {
      this.fillPlane.material.forEach(m => m.dispose());
    } else {
      this.fillPlane.material.dispose();
    }
    if (this.shadowPlane.geometry && this.shadowPlane.geometry !== this.fillPlane.geometry) {
      this.shadowPlane.geometry.dispose();
    }
    if (Array.isArray(this.shadowPlane.material)) {
      this.shadowPlane.material.forEach(m => m.dispose());
    } else {
      this.shadowPlane.material.dispose();
    }
    this.blurPlane.geometry.dispose();
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }
  }
}

class ThreeViewerEngine {
  private canvas: HTMLCanvasElement | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private viewerComposer: PPComposer | null = null;
  public viewerGlitchEffect: DigitalGlitchEffect | null = null;
  public viewerSmaaEffect: PPSMAAEffect | null = null;
  private glitchEndTime = 0;
  private wasLimitOrCollisionActive = false;
  private clock: THREE.Timer | null = null;
  private modelGroup: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;

  private animationId: number | null = null;

  // Configurations
  private configUrlParams: { modelFile: string; configFile: string | null; targetTitle: string; modelPath: string; envPath: string; envFile: string; visuals: any } | null = null;

  // Joints & Limits
  private loadedJoints: Record<string, THREE.Object3D> = {};
  private jointRings: Record<string, THREE.Mesh> = {};
  private jointAnimations: Record<string, any> = {};
  public JOINT_CONFIG: JointConfig[] = []; // Used internally, also pushed to Zustand

  // 동적 케이블(Hose) 관리 프로퍼티
  private dynamicHoses: HighPerfDynamicHose[] = [];
  private dynamicPistons: DynamicPistonLink[] = [];
  private ledMaterials: (THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial)[] = [];
  private activeLedConfig: LedConfig = { ...DEFAULT_LED_CONFIG };
  private _ledOffColor = new THREE.Color('#c8c8c8');
  private _ledBlackColor = new THREE.Color(0x000000);
  private currentModelRoot: THREE.Object3D | null = null;
  private contactShadowFloor: ContactShadowFloor | null = null;
  private contactShadowTargetJoint: THREE.Object3D | null = null;
  private _tempFloorPos = new THREE.Vector3();
  private _tempCamTarget = new THREE.Vector3();
  private modelLoadedSizeText: string = "OK";
  private envLoadedSizeText: string = "1.5MB";

  // 물리 충돌(BVH) 및 텔레메트리 프로퍼티
  public jointTelemetry: Record<string, JointTelemetry> = {};
  public partColliders: Record<string, PartCollisionCollider> = {};
  public activeCollisionPairs: [string, string][] = [];
  public lastCollisionPair: [string, string] | null = null;
  private pairMaskedTrianglesA = new Map<string, Set<number>>();
  private pairMaskedTrianglesB = new Map<string, Set<number>>();
  private bvhStackA = new Int32Array(128);
  private bvhStackB = new Int32Array(128);
  private invAMatrix = new THREE.Matrix4();
  private bToAMatrix = new THREE.Matrix4();
  public isCalibrationBypass = false;

  private ringFades: Record<string, any> = {};
  private easeInOutExpo = gsap.parseEase("expo.inOut");
  private baseScale = 1.0;

  // Gyro / device tracking
  private identity = new THREE.Quaternion();
  private lastQ: THREE.Quaternion | null = null;
  private smoothQ: THREE.Quaternion | null = null;
  private lastX = 0; private lastY = 0; private lastZ = 0;
  private lastShakeTime = 0;
  private activePress: { id: string | null, delta: number, limitHit: boolean } = { id: null, delta: 0, limitHit: false };

  // Helper bindings
  private handleResizeBound = this.handleResize.bind(this);
  private handleOrientationBound = this.handleOrientation.bind(this);
  private handleMotionBound = this.handleMotion.bind(this);

  public init(canvas: HTMLCanvasElement, modelParam: string | null) {
    if (this.renderer) return; // Prevent double init
    this.canvas = canvas;
    // Three.js 170+ uses THREE.Timer built-in core for time management
    this.clock = new THREE.Timer();

    let targetFile = 'empty.glb';
    let targetTitle = 'EMPTY';
    let configFile = null;

    if (modelParam) {
      targetFile = modelParam + '.glb';
      configFile = modelParam + '.json';
      targetTitle = modelParam.toUpperCase();
    }

    this.configUrlParams = {
      modelPath: '/models/',
      modelFile: targetFile,
      configFile: configFile,
      envPath: '/textures/',
      envFile: 'envmap.hdr',
      targetTitle,
      visuals: {
        debug: false,
        base_plate: { ...DEFAULT_BASE_PLATE_CONFIG },
        joint_rings: { enabled: true, color: "var(--color-doosan-secondary)", radius: 0.35, tube: 0.02, opacity: 1.0 },
        cables: { ...DEFAULT_CABLES_CONFIG },
        pistons: { ...DEFAULT_PISTONS_CONFIG },
        collision: { ...DEFAULT_COLLISION_CONFIG },
        led: { ...DEFAULT_LED_CONFIG }
      }
    };

    useViewerStore.getState().setModelInfo(targetFile, targetTitle);

    this.scene = new THREE.Scene();
    this.scene.background = null;

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 0.5, 1.5);
    this.camera.lookAt(0, 0, 0);

    const rawBgHex = resolveCssColor('var(--color-doosan-bg)', '#ffffff');

    const dpr = Math.min(window.devicePixelRatio, 2);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      powerPreference: 'high-performance',
      antialias: false,
      stencil: false,
      depth: true,
      alpha: true
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(rawBgHex, 1.0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // postprocessing 전용 파이프라인 (Outline + SMAA 안티앨리어싱 단일 패스 통합)
    this.viewerComposer = new PPComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 2
    });
    const viewerRenderPass = new PPRenderPass(this.scene, this.camera);
    this.viewerComposer.addPass(viewerRenderPass);

    this.viewerGlitchEffect = new DigitalGlitchEffect();
    this.viewerSmaaEffect = new PPSMAAEffect();
    const viewerEffectPass = new PPEffectPass(
      this.camera,
      this.viewerGlitchEffect,
      this.viewerSmaaEffect
    );
    this.viewerComposer.addPass(viewerEffectPass);

    // 조명 설정 (스튜디오 3점 조명 및 모델 맞춤형 타이트 섀도우)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    if (this.scene) this.scene.add(ambientLight);

    // 주광 (Key Light) - 적정 거리(4.4u) 전진 배치 및 모델 중심(0, 0.25, 0) 조준
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(2.2, 3.2, 2.2);
    keyLight.target.position.set(0, 0.25, 0);
    if (this.scene) {
      this.scene.add(keyLight.target);
      this.scene.add(keyLight);
    }
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.bias = -0.0001;
    keyLight.shadow.normalBias = 0.008;
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 6.0;
    keyLight.shadow.camera.left = -0.65;
    keyLight.shadow.camera.right = 0.65;
    keyLight.shadow.camera.top = 0.85;
    keyLight.shadow.camera.bottom = -0.15;

    // 보조광 (Fill Light) - 좌측 암부의 디테일을 살려주는 쿨톤 필라이트
    const fillLight = new THREE.DirectionalLight(0xd0e0ff, 0.8);
    fillLight.position.set(-3.0, 1.5, 2.0);
    fillLight.castShadow = false;
    if (this.scene) this.scene.add(fillLight);

    // 역광 (Rim Light) - 로봇팔 후면에서 형태 윤곽선과 메탈릭 림 하이라이트 생성
    const rimLight = new THREE.DirectionalLight(0xffffff, 1.8);
    rimLight.position.set(0, 3.5, -4.5);
    rimLight.castShadow = false;
    if (this.scene) this.scene.add(rimLight);

    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);

    window.addEventListener('resize', this.handleResizeBound);

    // Initial Loading Procedure
    const runSequence = async () => {
      useViewerStore.getState().setErasing(false);
      useViewerStore.getState().clearLoadingLog();
      useViewerStore.getState().setLoadingPercent(0);
      useViewerStore.getState().setIsLoadingVisible(true);

      // 관절 설정(JSON)은 용량이 작으므로 로딩바 표시에서 제외하고 선행 비동기 로드
      await this.loadJointConfig();

      // 파일 실제 용량(Content-Length) 비례 동적 구간 및 MB 실측치 산정
      const envUrl = `${this.configUrlParams?.envPath || '/textures/'}${this.configUrlParams?.envFile || 'envmap.hdr'}`;
      const modelUrl = `${this.configUrlParams?.modelPath || '/models/'}${this.configUrlParams?.modelFile || 'empty.glb'}`;

      const coreBytes = 9.4 * 1024 * 1024; // 9.4MB
      const [envBytes, modelBytes] = await Promise.all([
        this.getFileSize(envUrl, 1.5 * 1024 * 1024),
        this.getFileSize(modelUrl, 2.5 * 1024 * 1024)
      ]);

      this.envLoadedSizeText = `${(envBytes / (1024 * 1024)).toFixed(1)}MB`;
      this.modelLoadedSizeText = `${(modelBytes / (1024 * 1024)).toFixed(1)}MB`;

      const totalBytes = coreBytes + envBytes + modelBytes;
      // Core Engine 목표 누적 % (최소 20%, 최대 70%)
      const coreTargetPct = Math.min(70, Math.max(20, Math.round((coreBytes / totalBytes) * 100)));
      // Environment 목표 누적 % (최소 coreTargetPct + 8%, 최대 88%)
      const envTargetPct = Math.min(88, Math.max(coreTargetPct + 8, Math.round(((coreBytes + envBytes) / totalBytes) * 100)));

      // 1. Core Engine (MediaPipe + Three.js 등 주요 엔진 로딩)
      await this.runLoadingStep("Core Engine", coreTargetPct, async (cb) => {
        for (let p = 15; p <= 100; p += 25) {
          cb(p);
          await new Promise(r => setTimeout(r, 60));
        }
      });

      // 2. Environment (envmap.hdr 환경맵 로딩)
      await this.runLoadingStep("Environment", envTargetPct, async (cb) => {
        await this.loadEnvironmentAssets(cb);
      });

      // 3. Robot Parts (로봇 3D 모델 부품 로딩)
      await this.runLoadingStep("Robot Parts", 100, async (cb) => {
        await this.loadRobotModel(cb);
      });

      // 로딩 완료 후 잠시 대기
      await new Promise(r => setTimeout(r, 600));
      
      // 프리로더 페이드아웃 시작
      useViewerStore.getState().setIsLoadingVisible(false);
      
      // Zustand의 메인 로딩 상태 해제
      useViewerStore.getState().setLoading(false);
    };
    runSequence();

    // Subscribe to Zustand state changes instead of animating inside a closed loop directly
    useViewerStore.subscribe((state) => {
      this.activePress = state.activePress;
    });

    // Optional workaround for iOS Safari passive listener errors
    document.addEventListener('touchmove', this.touchPreventDefault, { passive: false });
  }

  private async runLoadingStep(label: string, targetGlobalPercent: number, taskPromise: (cb: (p: number) => void) => Promise<void>, customSuccessText?: () => string) {
    const store = useViewerStore.getState();
    store.addLoadingLog(label);
    await new Promise(r => setTimeout(r, 200));

    const startPercent = store.loadingPercent;
    const range = targetGlobalPercent - startPercent;
    let localIdealPercent = 0;
    let realLoadingFinished = false;

    const task = taskPromise((localPct) => { localIdealPercent = localPct; })
      .then(() => { localIdealPercent = 100; realLoadingFinished = true; })
      .catch((e) => { console.error(e); realLoadingFinished = true; });

    let currentVisual = startPercent;

    await new Promise<void>((resolve) => {
      const loop = () => {
        const tempTarget = startPercent + (localIdealPercent / 100) * range;
        const diff = tempTarget - currentVisual;

        currentVisual += diff * 0.08;
        if (currentVisual > tempTarget) currentVisual = tempTarget;

        if (realLoadingFinished) {
          const finalDiff = targetGlobalPercent - currentVisual;
          currentVisual += finalDiff * 0.1;

          if (targetGlobalPercent - currentVisual < 0.5) {
            currentVisual = targetGlobalPercent;
            store.setLoadingPercent(currentVisual);
            resolve();
            return;
          }
        }

        store.setLoadingPercent(currentVisual);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });

    await task;

    const msg = customSuccessText ? customSuccessText() : undefined;
    store.updateLoadingLog(label, true, msg);
    await new Promise(r => setTimeout(r, 300));
  }

  private touchPreventDefault = (e: TouchEvent) => {
    if (e.touches.length > 1) e.preventDefault();
  };

  public updateBackgroundColorFromCSS() {
    if (typeof window === 'undefined') return;
    const rawHex = resolveCssColor('var(--color-doosan-bg)', '#ffffff');
    if (this.renderer) {
      this.renderer.setClearColor(rawHex, 1.0);
    }
  }

  private handleResize() {
    if (!this.camera || !this.renderer) return;
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.viewerComposer) {
      this.viewerComposer.setSize(window.innerWidth, window.innerHeight);
    }
    this.updateBackgroundColorFromCSS();
  }

  public triggerViewerGlitch(durationSec: number = 0.2) {
    if (!this.viewerGlitchEffect) return;
    this.viewerGlitchEffect.setActive(true);
    this.viewerGlitchEffect.updateParameters('mild');
    this.glitchEndTime = performance.now() + (durationSec * 1000);
  }

  // ============== HELPER MATH & LOGICS ==============

  private mapRangeClamped(value: number, inMin: number, inMax: number, outMin: number, outMax: number) {
    const trueMin = Math.min(inMin, inMax);
    const trueMax = Math.max(inMin, inMax);
    const clampedVal = Math.max(trueMin, Math.min(trueMax, value));
    if (Math.abs(inMax - inMin) < 0.0001) return outMin;
    return (clampedVal - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
  }

  private resolveConfigVariables(data: any) {
    const config = this.configUrlParams!.visuals;
    const vars = data.variables;
    const joints = data.joints;
    const compute = (expr: string) => {
      let processed = expr.replace(/\$([a-zA-Z0-9_]+)/g, (match, varName) => {
        return (vars[varName] === undefined) ? '0' : vars[varName].toString();
      });
      try { return new Function('return ' + processed)(); } catch (e) { return 0; }
    };
    const traverse = (obj: any) => {
      for (let key in obj) {
        const val = obj[key];
        if (typeof val === 'string' && val.includes('$')) obj[key] = compute(val);
        else if (typeof val === 'object' && val !== null) traverse(val);
      }
    };

    if (vars) {
      if (data.visuals) traverse(data.visuals);
      if (data.cables) traverse(data.cables);
      if (data.pistons) traverse(data.pistons);
      if (data.collision) traverse(data.collision);
      if (data.joints) traverse(data.joints);
    }

    config.base_plate = { ...DEFAULT_BASE_PLATE_CONFIG };
    config.led = { ...DEFAULT_LED_CONFIG };
    if (data.visuals) {
      if (data.visuals.base_plate) Object.assign(config.base_plate, data.visuals.base_plate);
      if (data.visuals.joint_rings) Object.assign(config.joint_rings, data.visuals.joint_rings);
      if (data.visuals.debug !== undefined) config.debug = data.visuals.debug;
      if (data.visuals.cables) Object.assign(config.cables, data.visuals.cables);
      if (data.visuals.pistons) Object.assign(config.pistons, data.visuals.pistons);
      if (data.visuals.collision) Object.assign(config.collision, data.visuals.collision);
      if (data.visuals.led) Object.assign(config.led, data.visuals.led);
    }
    if (data.cables) {
      Object.assign(config.cables, data.cables);
    }
    if (data.pistons) {
      Object.assign(config.pistons, data.pistons);
    }
    if (data.collision) {
      Object.assign(config.collision, data.collision);
    }

    if (!data || (!data.variables && !data.joints)) return data.joints || data;
    return joints;
  }

  private async loadJointConfig() {
    // 모델 전환 시 이전 모델의 케이블 설정이 남지 않도록 기본값으로 초기화
    if (this.configUrlParams?.visuals) {
      this.configUrlParams.visuals.cables = { ...DEFAULT_CABLES_CONFIG, items: [] };
      this.configUrlParams.visuals.pistons = { ...DEFAULT_PISTONS_CONFIG, items: [] };
    }

    if (!this.configUrlParams?.configFile) return;
    try {
      const fullPath = `${this.configUrlParams.modelPath}${this.configUrlParams.configFile}?v=${Date.now()}`;
      const response = await fetch(fullPath);
      if (!response.ok) throw new Error("Config not found");
      const rawData = await response.json();

      if (rawData && rawData.visuals && rawData.visuals.name) {
        useViewerStore.getState().setModelInfo(this.configUrlParams.modelFile, rawData.visuals.name);
      }

      let finalJointConfig: JointConfig[] = [];
      if (rawData && (rawData.variables || rawData.visuals || rawData.cables)) finalJointConfig = this.resolveConfigVariables(rawData);
      else if (Array.isArray(rawData)) finalJointConfig = rawData;
      else if (rawData && rawData.joints) finalJointConfig = rawData.joints;

      if (finalJointConfig && finalJointConfig.length > 0) {
        finalJointConfig.forEach(joint => {
          if (!joint.label) joint.label = joint.id;
          if (!joint.id.endsWith('_joint')) {
            joint.id = joint.id + '_joint';
          }
          if (joint.constraint && joint.constraint.target) {
            if (!joint.constraint.target.endsWith('_joint')) {
              joint.constraint.target = joint.constraint.target + '_joint';
            }
          }
        });

        this.JOINT_CONFIG = finalJointConfig;
        useViewerStore.getState().setJoints(this.JOINT_CONFIG);
      }
    } catch (e) { console.warn("Config Load Error", e); this.JOINT_CONFIG = []; }
  }

  // ============== SCENE GEN & VISUALS ==============

  private createBaseContactShadow(parentObj: THREE.Object3D, config: any, autoShadowFar = 0) {
    if (this.contactShadowFloor) {
      this.contactShadowFloor.dispose();
      this.contactShadowFloor = null;
    }
    this.contactShadowTargetJoint = null;
    if (!config || !config.enabled || !this.scene) return;

    this.contactShadowFloor = new ContactShadowFloor(config, autoShadowFar, this.renderer ?? undefined);
    this.contactShadowTargetJoint = parentObj;

    // 부모 노드의 축소 스케일 왜곡을 차단하기 위해 scene 직속에 독립 배치 (스케일 1.0 유지)
    this.scene.add(this.contactShadowFloor.group);

    // 초기 위치를 targetJoint의 월드 좌표로 설정
    parentObj.updateWorldMatrix(true, false);
    parentObj.getWorldPosition(this._tempFloorPos);
    this.contactShadowFloor.group.position.copy(this._tempFloorPos);
    if (this.modelGroup) {
      this.contactShadowFloor.group.quaternion.copy(this.modelGroup.quaternion);
    }
    this.contactShadowFloor.group.updateMatrixWorld(true);
  }

  private createJointRing(parentObj: THREE.Object3D, jointId: string, visualConfig: any) {
    if (!visualConfig || !visualConfig.enabled) return;
    const debugMode = this.configUrlParams?.visuals.debug;
    const geometry = new THREE.TorusGeometry(visualConfig.radius, visualConfig.tube, 32, 100);
    let material;
    if (debugMode) {
      material = new THREE.MeshBasicMaterial({ color: 0x00ff00, wireframe: true, depthTest: false });
    } else {
      const glowColor = new THREE.Color(visualConfig.color);
      glowColor.multiplyScalar(1.8);
      material = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: true });
    }
    const ring = new THREE.Mesh(geometry, material);
    const jointConf = this.JOINT_CONFIG.find(j => j.id === jointId);
    if (jointConf) {
      if (jointConf.axis === 'x') ring.rotation.y = Math.PI / 2;
      else if (jointConf.axis === 'y') ring.rotation.x = Math.PI / 2;
    }
    ring.visible = debugMode;
    parentObj.add(ring);
    this.jointRings[jointId] = ring;
  }

  /**
   * 모델 내에서 'HD.cable' (또는 설정된 재질명 / *_cable 메쉬의 재질)을 찾아 복제 반환
   */
  private extractCableMaterial(model: THREE.Object3D, targetMatName = 'HD.cable'): THREE.MeshStandardMaterial {
    let foundMat: any = null;
    let fallbackCableMeshMat: any = null;
    const targetLower = targetMatName.toLowerCase();

    model.traverse((node: any) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!foundMat && (m.name || '').toLowerCase() === targetLower) {
          foundMat = m;
        }
        if (!fallbackCableMeshMat && (node.name || '').toLowerCase().includes('cable')) {
          fallbackCableMeshMat = m;
        }
      }
    });

    const source: any = foundMat || fallbackCableMeshMat;
    if (source) {
      const cloned = source.clone() as THREE.MeshStandardMaterial;
      // TubeGeometry에는 color 버텍스 어트리뷰트가 없으므로 vertexColors 비활성화
      if (cloned.vertexColors) {
        cloned.vertexColors = false;
      }
      cloned.side = THREE.FrontSide;
      cloned.needsUpdate = true;
      return cloned;
    }

    // 폴백 기본 케이블 재질
    return new THREE.MeshStandardMaterial({
      name: targetMatName,
      color: 0x1a1a1a,
      metalness: 0.05,
      roughness: 0.55,
      envMapIntensity: 0.6
    });
  }

  /**
   * 로봇모델명.json의 cables 설정 및 hoseN_start / hoseN_end 규칙에 따라 동적 튜브 생성
   */
  private initDynamicHoses(model: THREE.Object3D, cableConfig: CablesConfig) {
    this.clearDynamicHoses();
    if (!cableConfig || !cableConfig.enabled) return;

    const prefix = cableConfig.prefix || 'hose';
    const baseMaterial = this.extractCableMaterial(model, cableConfig.material || 'HD.cable');
    const customItems = Array.isArray(cableConfig.items) ? cableConfig.items : [];

    // count가 명시되어 있으면 1..count, 없으면 items 길이 또는 최대 10개까지 자동 탐색
    const maxIndex = cableConfig.count > 0 ? cableConfig.count : Math.max(customItems.length, 10);

    for (let i = 1; i <= maxIndex; i++) {
      const hoseId = `${prefix}${i}`;
      const itemOverride: CableItemConfig =
        customItems.find(it => it.id === hoseId) || customItems[i - 1] || {};

      const startName = itemOverride.start || `${hoseId}_start`;
      const endName = itemOverride.end || `${hoseId}_end`;

      const anchorStart = model.getObjectByName(startName);
      const anchorEnd = model.getObjectByName(endName);

      if (!anchorStart || !anchorEnd) {
        // count가 명시되지 않은 자동 탐색 모드에서는 더 이상 없으면 중단
        if (cableConfig.count <= 0 && i > customItems.length) break;
        continue;
      }

      const baseTension = Number(itemOverride.tension ?? cableConfig.tension ?? 0.45);

      const hose = new HighPerfDynamicHose({
        name: `${hoseId}_mesh`,
        rootModel: model,
        anchorStart,
        anchorEnd,
        material: baseMaterial.clone(),
        radius: Number(itemOverride.radius ?? cableConfig.radius ?? 0.04),
        tubularSegments: Number(itemOverride.tubularSegments ?? cableConfig.tubularSegments ?? 32),
        radialSegments: Number(itemOverride.radialSegments ?? cableConfig.radialSegments ?? 16),
        tension: baseTension,
        startTension: itemOverride.startTension !== undefined ? Number(itemOverride.startTension) : baseTension,
        endTension: itemOverride.endTension !== undefined ? Number(itemOverride.endTension) : baseTension
      });

      model.add(hose.mesh);
      this.dynamicHoses.push(hose);
    }
  }

  /**
   * 관절 회전 후 모든 동적 튜브의 정점 버퍼를 갱신 (전체 씬그래프 순회 없이 앵커 계층만 국소 갱신)
   */
  public updateDynamicHoses() {
    if (this.dynamicHoses.length === 0 || !this.currentModelRoot) return;
    for (let i = 0; i < this.dynamicHoses.length; i++) {
      this.dynamicHoses[i].update();
    }
  }

  /**
   * 동적 케이블 지오메트리 및 재질 메모리 완전 해제
   */
  private clearDynamicHoses() {
    this.dynamicHoses.forEach(h => h.dispose());
    this.dynamicHoses = [];
  }

  private initDynamicPistons(model: THREE.Object3D, pistonConfig?: PistonsConfig) {
    this.dynamicPistons = [];
    if (pistonConfig && pistonConfig.enabled === false) return;

    const registeredKeys = new Set<string>();
    const registerPair = (id: string, nameA: string, nameB: string) => {
      const anchorA = model.getObjectByName(nameA);
      const anchorB = model.getObjectByName(nameB);
      if (!anchorA || !anchorB) return;
      const key = `${anchorA.uuid}:${anchorB.uuid}`;
      if (registeredKeys.has(key)) return;
      registeredKeys.add(key);
      this.dynamicPistons.push(new DynamicPistonLink({ id, anchorA, anchorB }));
    };

    const customItems = Array.isArray(pistonConfig?.items) ? pistonConfig!.items : [];
    if (customItems.length > 0) {
      customItems.forEach((item: PistonItemConfig, idx: number) => {
        const nameA = item.anchorA || item.start;
        const nameB = item.anchorB || item.end;
        if (nameA && nameB) {
          registerPair(item.id || `piston_${idx + 1}`, nameA, nameB);
        }
      });
    } else {
      const autoCandidates: [string, string, string][] = [
        ['piston_center', 'lower_anchor', 'upper_anchor'],
        ['piston_L', 'lower_anchor_L', 'upper_anchor_L'],
        ['piston_R', 'lower_anchor_R', 'upper_anchor_R'],
        ['piston_l', 'lower_anchor_l', 'upper_anchor_l'],
        ['piston_r', 'lower_anchor_r', 'upper_anchor_r'],
        ['piston_1', 'lower_anchor_1', 'upper_anchor_1'],
        ['piston_2', 'lower_anchor_2', 'upper_anchor_2'],
        ['piston_1_std', 'piston1_start', 'piston1_end'],
        ['piston_2_std', 'piston2_start', 'piston2_end']
      ];
      for (const [id, nameA, nameB] of autoCandidates) {
        registerPair(id, nameA, nameB);
      }
    }

    this.updateDynamicPistons();
  }

  public updateDynamicPistons() {
    if (this.dynamicPistons.length === 0 || !this.currentModelRoot) return;
    for (let i = 0; i < this.dynamicPistons.length; i++) {
      this.dynamicPistons[i].update();
    }
  }

  private async getFileSize(url: string, defaultBytes: number): Promise<number> {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const len = res.headers.get('content-length');
      if (len) {
        const bytes = parseInt(len, 10);
        if (!isNaN(bytes) && bytes > 0) return bytes;
      }
    } catch {
      // Ignore head request error in case of strict CORS or network limits
    }
    return defaultBytes;
  }

  private loadEnvironmentAssets(cb?: (p: number) => void): Promise<void> {
    return new Promise((resolve) => {
      if (!this.configUrlParams || !this.scene) return resolve();
      new HDRLoader()
        .setPath(this.configUrlParams.envPath)
        .load(
          this.configUrlParams.envFile,
          env => {
            env.mapping = THREE.EquirectangularReflectionMapping;
            this.scene!.environment = env;
            // 환경광(IBL) 과다로 인해 섀도우가 씻겨나가지 않도록 강도 제어 (기본값 0.45, visuals.environmentIntensity로 제어 가능)
            (this.scene as any).environmentIntensity = Number(this.configUrlParams?.visuals?.environmentIntensity ?? 0.45);
            if (cb) cb(100);
            resolve();
          },
          xhr => {
            if (xhr.total > 0) {
              this.envLoadedSizeText = `${(xhr.total / (1024 * 1024)).toFixed(1)}MB`;
              if (cb) cb(Math.round((xhr.loaded / xhr.total) * 100));
            } else if (xhr.loaded > 0) {
              this.envLoadedSizeText = `${(xhr.loaded / (1024 * 1024)).toFixed(1)}MB`;
            }
          },
          err => {
            console.error('Environment HDR Load Error:', err);
            resolve();
          }
        );
    });
  }

  private loadRobotModel(cb?: (p: number) => void): Promise<void> {
    return new Promise((resolveMain, rejectMain) => {
      if (!this.configUrlParams || !this.scene) return resolveMain();

      const attemptLoad = (fileToLoad: string, isFallback: boolean) => {
        new GLTFLoader()
          .setPath(this.configUrlParams!.modelPath)
          .setDRACOLoader(getDracoLoader())
          .load(fileToLoad, gltf => {
          if (isFallback) {
            useViewerStore.getState().setModelInfo('empty.glb', 'EMPTY');
            this.configUrlParams!.targetTitle = 'EMPTY';
          }
          const model = gltf.scene;
          if (gltf.animations && gltf.animations.length > 0) {
            this.mixer = new THREE.AnimationMixer(model);
            gltf.animations.forEach((clip) => this.mixer!.clipAction(clip).play());
          }
          const box = new THREE.Box3().setFromObject(model);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());

          this.baseScale = 0.5 / Math.max(size.x, size.y, size.z);
          model.scale.setScalar(this.baseScale);

          const targetY = (box.min.y + size.y * 0.5) * this.baseScale;
          model.position.set(-center.x * this.baseScale, -targetY, -center.z * this.baseScale);

          model.updateMatrixWorld(true);
          const visuals = this.configUrlParams!.visuals || {};

          if (visuals.base_plate && visuals.base_plate.target) {
            const baseJoint = model.getObjectByName(visuals.base_plate.target);
            if (baseJoint) {
              const basePos = new THREE.Vector3();
              baseJoint.getWorldPosition(basePos);
              model.position.x -= basePos.x;
              model.position.z -= basePos.z;
            }
          }

          if (visuals.base_plate && visuals.base_plate.enabled) {
            let targetObj: THREE.Object3D = model;
            const pConf = visuals.base_plate;
            if (pConf.target) {
              const found = model.getObjectByName(pConf.target);
              if (found) targetObj = found;
            }
            model.updateMatrixWorld(true);
            const normalizedBox = new THREE.Box3().setFromObject(model);
            const floorWorldPos = new THREE.Vector3();
            targetObj.getWorldPosition(floorWorldPos);
            const robotHeight = Math.max(0.25, normalizedBox.max.y - floorWorldPos.y);
            const autoShadowFar = Math.max(0.4, robotHeight * 1.15);
            this.createBaseContactShadow(targetObj, pConf, autoShadowFar);
          }

          this.JOINT_CONFIG.forEach(config => {
            const foundObj = model.getObjectByName(config.id);
            if (foundObj) {
              foundObj.rotation.order = 'ZYX';
              this.loadedJoints[config.id] = foundObj;
              useViewerStore.getState().setLogicalTarget(config.id, THREE.MathUtils.radToDeg(foundObj.rotation[config.axis as 'x' | 'y' | 'z']));
              this.createJointRing(foundObj, config.id, visuals.joint_rings);
            }
          });

          this.activeLedConfig = { ...DEFAULT_LED_CONFIG, ...(visuals.led || {}) };
          const ledConf = this.activeLedConfig;
          this.ledMaterials = [];

          model.traverse(m => {
            if ((m as THREE.Mesh).isMesh) {
              const mesh = m as THREE.Mesh;
              if (mesh.name && mesh.name.startsWith('base_plate')) return;
              if (mesh.material) {
                mesh.material = Array.isArray(mesh.material)
                  ? mesh.material.map((mMat: any) => mMat.clone())
                  : (mesh.material as THREE.Material).clone();
              }
              const isLedMesh = (mesh.name || '').toLowerCase().endsWith('_led');
              if (isLedMesh && ledConf.enabled !== false && mesh.material) {
                const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                const offColorHex = resolveCssColor(ledConf.offColor, '#c8c8c8');
                mats.forEach((mMat: any) => {
                  if (mMat && (mMat.isMeshStandardMaterial || mMat.isMeshPhysicalMaterial)) {
                    mMat.toneMapped = false;
                    mMat.emissiveIntensity = Number(ledConf.emissiveIntensity ?? 1.5);
                    if (ledConf.color && mMat.emissive) {
                      mMat.emissive.set(resolveCssColor(ledConf.color, 'var(--color-doosan-secondary)'));
                      if (mMat.color) mMat.color.set(offColorHex);
                    } else if (mMat.emissive && mMat.emissive.getHex() === 0x000000 && mMat.color) {
                      mMat.emissive.copy(mMat.color);
                      mMat.color.set(offColorHex);
                    }
                    mMat.userData = { ...(mMat.userData || {}), isLedMaterial: true };
                    mMat.needsUpdate = true;
                    this.ledMaterials.push(mMat);
                  }
                });
              }
              const mat = mesh.material as any;
              if (mesh.geometry.type === 'TorusGeometry' || mat?.type === 'ShaderMaterial' || mat?.wireframe) {
                mesh.castShadow = false; mesh.receiveShadow = false;
              } else {
                mesh.castShadow = true; mesh.receiveShadow = true;
                if (mesh.material) {
                  if (Array.isArray(mesh.material)) {
                    mesh.material.forEach((mMat: any) => { mMat.shadowSide = THREE.BackSide; });
                  } else {
                    mat.shadowSide = THREE.BackSide;
                  }
                }
              }
            }
          });

          this.currentModelRoot = model;
          this.modelGroup!.add(model);
          model.updateMatrixWorld(true);

          // 고정 케이블 PBR 세팅 완료 후 동적 케이블(hose1 ~ hoseN) 초기화
          if (visuals.cables && visuals.cables.enabled) {
            this.initDynamicHoses(model, visuals.cables);
          }
          this.initDynamicPistons(model, visuals.pistons);

          // 물리 충돌(BVH) 콜라이더 및 관절 텔레메트리 초기화
          this.initPartCollisionColliders(model);
          this.initJointTelemetry();

          if (cb) cb(100);
          resolveMain();
        }, (xhr) => {
          if (xhr.total > 0) {
            const mb = (xhr.total / (1024 * 1024)).toFixed(1);
            this.modelLoadedSizeText = `${mb}MB`;
            if (cb) cb(Math.round((xhr.loaded / xhr.total) * 100));
          } else if (xhr.loaded > 0) {
            const mb = (xhr.loaded / (1024 * 1024)).toFixed(1);
            this.modelLoadedSizeText = `${mb}MB`;
            if (cb) cb(Math.min(90, Math.round(xhr.loaded / 50000)));
          }
        }, (error) => {
          if (!isFallback) {
            console.warn('Target model not found, falling back to EMPTY model...', error);
            attemptLoad('empty.glb', true);
          } else {
            console.error('Model Error:', error);
            useViewerStore.getState().setLoading(true, "Model Load Error");
            rejectMain(error);
          }
        });
      };
      attemptLoad(this.configUrlParams!.modelFile, false);
    });
  }

  // ============== COLLISION ENGINE & KINEMATICS ==============

  private getCollisionMeshesForJoint(jointObj: THREE.Object3D): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    const collect = (node: THREE.Object3D, isRoot: boolean) => {
      if (!isRoot && node.name && node.name.endsWith('_joint')) return;
      if (!isRoot && node.name && node.name.endsWith('_mesh')) return;
      if (!isRoot && node.name && (node.name.includes('_anchor') || node.name.includes('_piston'))) return;
      if (!isRoot && node.name && node.name.startsWith('base_plate')) return;

      if ((node as THREE.Mesh).isMesh) {
        const m = node as THREE.Mesh;
        const geoType = m.geometry?.type;
        const matType = (m.material as any)?.type;
        if (
          m.geometry?.attributes?.position &&
          geoType !== 'TorusGeometry' &&
          matType !== 'ShaderMaterial' &&
          !(m.material as any)?.wireframe
        ) {
          meshes.push(m);
        }
      }

      for (let i = 0; i < node.children.length; i++) {
        collect(node.children[i], false);
      }
    };
    collect(jointObj, true);
    return meshes;
  }

  private getNearestParentJointId(jointObj: THREE.Object3D): string | null {
    let curr: THREE.Object3D | null = jointObj.parent;
    while (curr && curr !== this.currentModelRoot && curr !== this.modelGroup) {
      if (curr.name && this.partColliders[curr.name]) {
        return curr.name;
      }
      curr = curr.parent;
    }
    return null;
  }

  private isAdjacentJointPair(idA: string, idB: string): boolean {
    const colA = this.partColliders[idA];
    const colB = this.partColliders[idB];
    if (!colA || !colB) return false;
    return (
      this.getNearestParentJointId(colA.jointObj) === idB ||
      this.getNearestParentJointId(colB.jointObj) === idA
    );
  }

  public initPartCollisionColliders(model: THREE.Object3D) {
    Object.values(this.partColliders).forEach(c => c.dispose());
    this.partColliders = {};
    this.activeCollisionPairs = [];
    this.pairMaskedTrianglesA.clear();
    this.pairMaskedTrianglesB.clear();

    const colConf = this.configUrlParams?.visuals?.collision || DEFAULT_COLLISION_CONFIG;
    if (!colConf.enabled) return;

    if (this.modelGroup) this.modelGroup.updateMatrixWorld(true);
    model.updateMatrixWorld(true);

    const candidateJointIds = ['base_joint', ...this.JOINT_CONFIG.map(j => j.id)];
    const uniqueJointIds = Array.from(new Set(candidateJointIds));

    for (const jointId of uniqueJointIds) {
      const jointObj =
        this.loadedJoints[jointId] ||
        model.getObjectByName(jointId) ||
        (jointId === 'base_joint' ? model.getObjectByName('base') : null);
      if (!jointObj) continue;

      const meshes = this.getCollisionMeshesForJoint(jointObj);
      if (meshes.length === 0) continue;

      this.partColliders[jointId] = new PartCollisionCollider(jointId, jointObj, meshes);
    }

    // [바닥 충돌 판정] Contact Shadow Cube 바닥('base_plate')을 독립 충돌 파츠로 등록
    if (this.contactShadowFloor && this.contactShadowFloor.cubeMesh) {
      this.partColliders['base_plate'] = new PartCollisionCollider(
        'base_plate',
        this.contactShadowFloor.group,
        [this.contactShadowFloor.cubeMesh]
      );
    }

    const ignoreAdjacent = colConf.ignoreAdjacentPairs !== false;
    const configuredPairs = colConf.pairs && colConf.pairs.length > 0
      ? colConf.pairs
      : (DEFAULT_COLLISION_CONFIG.pairs || []);

    const pairSet = new Set<string>();
    const rawPairs: [string, string][] = [];

    const normalizeColliderId = (raw: string) => {
      if (raw === 'base_plate') return 'base_plate';
      return raw.endsWith('_joint') ? raw : `${raw}_joint`;
    };

    const tryAddPair = (aRaw: string, bRaw: string) => {
      const a = normalizeColliderId(aRaw);
      const b = normalizeColliderId(bRaw);
      if (a === b || !this.partColliders[a] || !this.partColliders[b]) return;
      // base_plate는 바닥면이므로 인접 관절 제외 규칙과 무관하게 모든 관절과 충돌 검사
      if (a !== 'base_plate' && b !== 'base_plate' && ignoreAdjacent && this.isAdjacentJointPair(a, b)) return;
      const canon = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (pairSet.has(canon)) return;
      pairSet.add(canon);
      rawPairs.push([a, b]);
    };

    for (const [a, b] of configuredPairs) {
      tryAddPair(a, b);
    }

    const colliderIds = Object.keys(this.partColliders);
    for (let i = 0; i < colliderIds.length; i++) {
      for (let j = i + 1; j < colliderIds.length; j++) {
        tryAddPair(colliderIds[i], colliderIds[j]);
      }
    }

    this.activeCollisionPairs = rawPairs;

    if (colConf.autoMaskHingeSeam !== false) {
      this.calibrateRestHingeMasks(model);
    }
  }

  private calibrateRestHingeMasks(model: THREE.Object3D) {
    const saved: Record<string, number> = {};
    for (const jDef of this.JOINT_CONFIG) {
      const obj = this.loadedJoints[jDef.id];
      if (obj) saved[jDef.id] = obj.rotation[jDef.axis as 'x' | 'y' | 'z'];
    }

    model.updateMatrixWorld(true);

    for (const [idA, idB] of this.activeCollisionPairs) {
      const key = `${idA}|${idB}`;
      const maskA = new Set<number>();
      const maskB = new Set<number>();
      this.pairMaskedTrianglesA.set(key, maskA);
      this.pairMaskedTrianglesB.set(key, maskB);

      this.collectIntersectingTriangles(idA, idB, maskA, maskB);
    }

    for (const jDef of this.JOINT_CONFIG) {
      const obj = this.loadedJoints[jDef.id];
      if (obj && saved[jDef.id] !== undefined) obj.rotation[jDef.axis as 'x' | 'y' | 'z'] = saved[jDef.id];
    }
    model.updateMatrixWorld(true);
  }

  private collectIntersectingTriangles(idA: string, idB: string, outMaskA: Set<number>, outMaskB: Set<number>) {
    const colA = this.partColliders[idA];
    const colB = this.partColliders[idB];
    if (!colA || !colB || colA.nodes.length === 0 || colB.nodes.length === 0) return;

    colA.updateWorldOBB();
    colB.updateWorldOBB();
    if (!colA.worldOBB.intersectsOBB(colB.worldOBB)) return;

    this.invAMatrix.copy(colA.jointObj.matrixWorld).invert();
    this.bToAMatrix.multiplyMatrices(this.invAMatrix, colB.jointObj.matrixWorld);
    const m = this.bToAMatrix.elements;
    const m00 = m[0], m01 = m[4], m02 = m[8],  m03 = m[12];
    const m10 = m[1], m11 = m[5], m12 = m[9],  m13 = m[13];
    const m20 = m[2], m21 = m[6], m22 = m[10], m23 = m[14];

    const nodesA = colA.nodes;
    const nodesB = colB.nodes;
    const vertsA = colA.triVertices;
    const vertsB = colB.triVertices;
    const idxA = colA.triIndices;
    const idxB = colB.triIndices;

    const stackA = this.bvhStackA;
    const stackB = this.bvhStackB;
    stackA[0] = 0;
    stackB[0] = 0;
    let sp = 1;
    const maxStack = stackA.length - 4;

    while (sp > 0) {
      sp--;
      const nodeIdxA = stackA[sp];
      const nodeIdxB = stackB[sp];
      const na = nodesA[nodeIdxA];
      const nb = nodesB[nodeIdxB];

      const cx = (nb.minX + nb.maxX) * 0.5;
      const cy = (nb.minY + nb.maxY) * 0.5;
      const cz = (nb.minZ + nb.maxZ) * 0.5;
      const ex = (nb.maxX - nb.minX) * 0.5;
      const ey = (nb.maxY - nb.minY) * 0.5;
      const ez = (nb.maxZ - nb.minZ) * 0.5;

      const tcx = m00 * cx + m01 * cy + m02 * cz + m03;
      const tcy = m10 * cx + m11 * cy + m12 * cz + m13;
      const tcz = m20 * cx + m21 * cy + m22 * cz + m23;

      const tex = Math.abs(m00) * ex + Math.abs(m01) * ey + Math.abs(m02) * ez;
      const tey = Math.abs(m10) * ex + Math.abs(m11) * ey + Math.abs(m12) * ez;
      const tez = Math.abs(m20) * ex + Math.abs(m21) * ey + Math.abs(m22) * ez;

      if (tcx + tex < na.minX || tcx - tex > na.maxX) continue;
      if (tcy + tey < na.minY || tcy - tey > na.maxY) continue;
      if (tcz + tez < na.minZ || tcz - tez > na.maxZ) continue;

      const isLeafA = na.left === -1;
      const isLeafB = nb.left === -1;

      if (isLeafA && isLeafB) {
        for (let ia = na.triStart; ia < na.triStart + na.triCount; ia++) {
          const triIdA = idxA[ia];
          const baseA = triIdA * 9;
          const ax0 = vertsA[baseA],     ay0 = vertsA[baseA + 1], az0 = vertsA[baseA + 2];
          const ax1 = vertsA[baseA + 3], ay1 = vertsA[baseA + 4], az1 = vertsA[baseA + 5];
          const ax2 = vertsA[baseA + 6], ay2 = vertsA[baseA + 7], az2 = vertsA[baseA + 8];

          for (let ib = nb.triStart; ib < nb.triStart + nb.triCount; ib++) {
            const triIdB = idxB[ib];
            const baseB = triIdB * 9;
            const rbx0 = vertsB[baseB],     rby0 = vertsB[baseB + 1], rbz0 = vertsB[baseB + 2];
            const rbx1 = vertsB[baseB + 3], rby1 = vertsB[baseB + 4], rbz1 = vertsB[baseB + 5];
            const rbx2 = vertsB[baseB + 6], rby2 = vertsB[baseB + 7], rbz2 = vertsB[baseB + 8];

            const bx0 = m00 * rbx0 + m01 * rby0 + m02 * rbz0 + m03;
            const by0 = m10 * rbx0 + m11 * rby0 + m12 * rbz0 + m13;
            const bz0 = m20 * rbx0 + m21 * rby0 + m22 * rbz0 + m23;

            const bx1 = m00 * rbx1 + m01 * rby1 + m02 * rbz1 + m03;
            const by1 = m10 * rbx1 + m11 * rby1 + m12 * rbz1 + m13;
            const bz1 = m20 * rbx1 + m21 * rby1 + m22 * rbz1 + m23;

            const bx2 = m00 * rbx2 + m01 * rby2 + m02 * rbz2 + m03;
            const by2 = m10 * rbx2 + m11 * rby2 + m12 * rbz2 + m13;
            const bz2 = m20 * rbx2 + m21 * rby2 + m22 * rbz2 + m23;

            if (trianglesIntersect(ax0, ay0, az0, ax1, ay1, az1, ax2, ay2, az2, bx0, by0, bz0, bx1, by1, bz1, bx2, by2, bz2)) {
              outMaskA.add(triIdA);
              outMaskB.add(triIdB);
            }
          }
        }
      } else if (sp < maxStack) {
        if (isLeafA) {
          stackA[sp] = nodeIdxA; stackB[sp] = nb.left; sp++;
          stackA[sp] = nodeIdxA; stackB[sp] = nb.right; sp++;
        } else if (isLeafB) {
          stackA[sp] = na.left;  stackB[sp] = nodeIdxB; sp++;
          stackA[sp] = na.right; stackB[sp] = nodeIdxB; sp++;
        } else {
          stackA[sp] = na.left;  stackB[sp] = nb.left;  sp++;
          stackA[sp] = na.left;  stackB[sp] = nb.right; sp++;
          stackA[sp] = na.right; stackB[sp] = nb.left;  sp++;
          stackA[sp] = na.right; stackB[sp] = nb.right; sp++;
        }
      }
    }
  }

  private testPartPairIntersection(idA: string, idB: string): boolean {
    const colA = this.partColliders[idA];
    const colB = this.partColliders[idB];
    if (!colA || !colB || colA.nodes.length === 0 || colB.nodes.length === 0) return false;

    colA.updateWorldOBB();
    colB.updateWorldOBB();
    if (!colA.worldOBB.intersectsOBB(colB.worldOBB)) return false;

    const key = `${idA}|${idB}`;
    const maskA = this.pairMaskedTrianglesA.get(key);
    const maskB = this.pairMaskedTrianglesB.get(key);

    this.invAMatrix.copy(colA.jointObj.matrixWorld).invert();
    this.bToAMatrix.multiplyMatrices(this.invAMatrix, colB.jointObj.matrixWorld);

    const m = this.bToAMatrix.elements;
    const m00 = m[0], m01 = m[4], m02 = m[8],  m03 = m[12];
    const m10 = m[1], m11 = m[5], m12 = m[9],  m13 = m[13];
    const m20 = m[2], m21 = m[6], m22 = m[10], m23 = m[14];

    const nodesA = colA.nodes;
    const nodesB = colB.nodes;
    const vertsA = colA.triVertices;
    const vertsB = colB.triVertices;
    const idxA = colA.triIndices;
    const idxB = colB.triIndices;

    const stackA = this.bvhStackA;
    const stackB = this.bvhStackB;
    stackA[0] = 0;
    stackB[0] = 0;
    let sp = 1;
    const maxStack = stackA.length - 4;

    while (sp > 0) {
      sp--;
      const nodeIdxA = stackA[sp];
      const nodeIdxB = stackB[sp];
      const na = nodesA[nodeIdxA];
      const nb = nodesB[nodeIdxB];

      const cx = (nb.minX + nb.maxX) * 0.5;
      const cy = (nb.minY + nb.maxY) * 0.5;
      const cz = (nb.minZ + nb.maxZ) * 0.5;
      const ex = (nb.maxX - nb.minX) * 0.5;
      const ey = (nb.maxY - nb.minY) * 0.5;
      const ez = (nb.maxZ - nb.minZ) * 0.5;

      const tcx = m00 * cx + m01 * cy + m02 * cz + m03;
      const tcy = m10 * cx + m11 * cy + m12 * cz + m13;
      const tcz = m20 * cx + m21 * cy + m22 * cz + m23;

      const tex = Math.abs(m00) * ex + Math.abs(m01) * ey + Math.abs(m02) * ez;
      const tey = Math.abs(m10) * ex + Math.abs(m11) * ey + Math.abs(m12) * ez;
      const tez = Math.abs(m20) * ex + Math.abs(m21) * ey + Math.abs(m22) * ez;

      if (tcx + tex < na.minX || tcx - tex > na.maxX) continue;
      if (tcy + tey < na.minY || tcy - tey > na.maxY) continue;
      if (tcz + tez < na.minZ || tcz - tez > na.maxZ) continue;

      const isLeafA = na.left === -1;
      const isLeafB = nb.left === -1;

      if (isLeafA && isLeafB) {
        for (let ia = na.triStart; ia < na.triStart + na.triCount; ia++) {
          const triIdA = idxA[ia];
          if (maskA && maskA.has(triIdA)) continue;

          const baseA = triIdA * 9;
          const ax0 = vertsA[baseA],     ay0 = vertsA[baseA + 1], az0 = vertsA[baseA + 2];
          const ax1 = vertsA[baseA + 3], ay1 = vertsA[baseA + 4], az1 = vertsA[baseA + 5];
          const ax2 = vertsA[baseA + 6], ay2 = vertsA[baseA + 7], az2 = vertsA[baseA + 8];

          for (let ib = nb.triStart; ib < nb.triStart + nb.triCount; ib++) {
            const triIdB = idxB[ib];
            if (maskB && maskB.has(triIdB)) continue;

            const baseB = triIdB * 9;
            const rbx0 = vertsB[baseB],     rby0 = vertsB[baseB + 1], rbz0 = vertsB[baseB + 2];
            const rbx1 = vertsB[baseB + 3], rby1 = vertsB[baseB + 4], rbz1 = vertsB[baseB + 5];
            const rbx2 = vertsB[baseB + 6], rby2 = vertsB[baseB + 7], rbz2 = vertsB[baseB + 8];

            const bx0 = m00 * rbx0 + m01 * rby0 + m02 * rbz0 + m03;
            const by0 = m10 * rbx0 + m11 * rby0 + m12 * rbz0 + m13;
            const bz0 = m20 * rbx0 + m21 * rby0 + m22 * rbz0 + m23;

            const bx1 = m00 * rbx1 + m01 * rby1 + m02 * rbz1 + m03;
            const by1 = m10 * rbx1 + m11 * rby1 + m12 * rbz1 + m13;
            const bz1 = m20 * rbx1 + m21 * rby1 + m22 * rbz1 + m23;

            const bx2 = m00 * rbx2 + m01 * rby2 + m02 * rbz2 + m03;
            const by2 = m10 * rbx2 + m11 * rby2 + m12 * rbz2 + m13;
            const bz2 = m20 * rbx2 + m21 * rby2 + m22 * rbz2 + m23;

            if (trianglesIntersect(ax0, ay0, az0, ax1, ay1, az1, ax2, ay2, az2, bx0, by0, bz0, bx1, by1, bz1, bx2, by2, bz2)) {
              return true;
            }
          }
        }
      } else if (sp < maxStack) {
        if (isLeafA) {
          stackA[sp] = nodeIdxA; stackB[sp] = nb.left; sp++;
          stackA[sp] = nodeIdxA; stackB[sp] = nb.right; sp++;
        } else if (isLeafB) {
          stackA[sp] = na.left;  stackB[sp] = nodeIdxB; sp++;
          stackA[sp] = na.right; stackB[sp] = nodeIdxB; sp++;
        } else {
          stackA[sp] = na.left;  stackB[sp] = nb.left;  sp++;
          stackA[sp] = na.left;  stackB[sp] = nb.right; sp++;
          stackA[sp] = na.right; stackB[sp] = nb.left;  sp++;
          stackA[sp] = na.right; stackB[sp] = nb.right; sp++;
        }
      }
    }

    return false;
  }

  public checkLookAheadCollision(jointIdOrMap: string | Record<string, number>, candidateDeg?: number): [string, string] | null {
    const colConf = this.configUrlParams?.visuals?.collision || DEFAULT_COLLISION_CONFIG;
    if (!colConf.enabled || this.activeCollisionPairs.length === 0 || !this.currentModelRoot) return null;

    const angleMap: Record<string, number> = typeof jointIdOrMap === 'string'
      ? { [jointIdOrMap]: candidateDeg ?? (useViewerStore.getState().logicalTargets[jointIdOrMap] ?? 0) }
      : jointIdOrMap;

    const savedRotations: Record<string, number> = {};
    for (const jDef of this.JOINT_CONFIG) {
      const obj = this.loadedJoints[jDef.id];
      if (!obj) continue;
      savedRotations[jDef.id] = obj.rotation[jDef.axis as 'x' | 'y' | 'z'];
      const logicalDeg = angleMap[jDef.id] !== undefined
        ? angleMap[jDef.id]
        : (useViewerStore.getState().logicalTargets[jDef.id] ?? toDeg(obj.rotation[jDef.axis as 'x' | 'y' | 'z']));
      obj.rotation[jDef.axis as 'x' | 'y' | 'z'] = toRad(logicalDeg);
    }

    this.currentModelRoot.updateMatrixWorld(true);

    let hitPair: [string, string] | null = null;
    for (const [idA, idB] of this.activeCollisionPairs) {
      if (this.testPartPairIntersection(idA, idB)) {
        hitPair = [idA, idB];
        break;
      }
    }

    for (const jDef of this.JOINT_CONFIG) {
      const obj = this.loadedJoints[jDef.id];
      if (obj && savedRotations[jDef.id] !== undefined) {
        obj.rotation[jDef.axis as 'x' | 'y' | 'z'] = savedRotations[jDef.id];
      }
    }
    this.currentModelRoot.updateMatrixWorld(true);

    return hitPair;
  }

  private solveCollisionFreeMove(
    jointId: string,
    startDeg: number,
    desiredDeg: number,
    depJointId: string | null,
    curDepDeg: number,
    computeDepDeg: (primaryDeg: number) => number
  ): { safeDeg: number; safeDepDeg: number; hitPair: [string, string] | null } {
    const desiredDepDeg = computeDepDeg(desiredDeg);
    const totalDelta = desiredDeg - startDeg;

    if (Math.abs(totalDelta) <= 0.0001 && Math.abs(desiredDepDeg - curDepDeg) <= 0.0001) {
      return { safeDeg: desiredDeg, safeDepDeg: desiredDepDeg, hitPair: null };
    }

    const checkPose = (deg: number): [string, string] | null => {
      if (depJointId) {
        return this.checkLookAheadCollision({ [jointId]: deg, [depJointId]: computeDepDeg(deg) });
      }
      return this.checkLookAheadCollision(jointId, deg);
    };

    const startHit = checkPose(startDeg);
    if (startHit) {
      const desiredHit = checkPose(desiredDeg);
      if (!desiredHit) {
        return { safeDeg: desiredDeg, safeDepDeg: desiredDepDeg, hitPair: null };
      }
      if (Math.abs(desiredDeg) < Math.abs(startDeg)) {
        return { safeDeg: desiredDeg, safeDepDeg: desiredDepDeg, hitPair: desiredHit };
      }
      return { safeDeg: startDeg, safeDepDeg: curDepDeg, hitPair: startHit };
    }

    const colConf = this.configUrlParams?.visuals?.collision || DEFAULT_COLLISION_CONFIG;
    const sweepStep = Math.max(0.5, colConf.sweepStepDeg ?? 2.0);
    const numSteps = Math.max(1, Math.ceil(Math.abs(totalDelta) / sweepStep));

    let safeDeg = startDeg;
    let unsafeDeg = desiredDeg;
    let hitPair: [string, string] | null = null;

    for (let s = 1; s <= numSteps; s++) {
      const sampleDeg = startDeg + (totalDelta * s) / numSteps;
      const hit = checkPose(sampleDeg);
      if (hit) {
        hitPair = hit;
        unsafeDeg = sampleDeg;
        break;
      }
      safeDeg = sampleDeg;
    }

    if (!hitPair) {
      return { safeDeg: desiredDeg, safeDepDeg: desiredDepDeg, hitPair: null };
    }

    const steps = colConf.binarySearchSteps ?? 8;
    for (let i = 0; i < steps; i++) {
      const midDeg = (safeDeg + unsafeDeg) * 0.5;
      const midHit = checkPose(midDeg);
      if (midHit) {
        hitPair = midHit;
        unsafeDeg = midDeg;
      } else {
        safeDeg = midDeg;
      }
    }

    const marginDeg = Math.max(0, colConf.safetyMarginDeg ?? 0.3);
    if (marginDeg > 0 && Math.abs(safeDeg - startDeg) > 0.001) {
      const dir = Math.sign(safeDeg - startDeg);
      const backedOff = safeDeg - dir * marginDeg;
      if ((dir > 0 && backedOff > startDeg) || (dir < 0 && backedOff < startDeg)) {
        safeDeg = backedOff;
      } else {
        safeDeg = startDeg;
      }
    }

    return {
      safeDeg,
      safeDepDeg: computeDepDeg(safeDeg),
      hitPair
    };
  }

  private enforceDependentJointLimits(changedJointId: string) {
    const colConf = this.configUrlParams?.visuals?.collision || DEFAULT_COLLISION_CONFIG;
    if (colConf.cascadingAutoClamp === false) return;

    for (const jDef of this.JOINT_CONFIG) {
      if (jDef.id === changedJointId || !jDef.limits) continue;
      const dynLimits = this.getDynamicLimits(jDef);
      if (!dynLimits) continue;

      const curDeg = useViewerStore.getState().logicalTargets[jDef.id] ?? 0;
      const [min, max] = dynLimits;
      let clampedDeg = curDeg;
      if (curDeg < min) clampedDeg = min;
      else if (curDeg > max) clampedDeg = max;

      if (Math.abs(clampedDeg - curDeg) > 0.001) {
        if (!this.checkLookAheadCollision(jDef.id, clampedDeg)) {
          useViewerStore.getState().setLogicalTarget(jDef.id, clampedDeg);
          const obj = this.loadedJoints[jDef.id];
          if (obj) obj.rotation[jDef.axis as 'x' | 'y' | 'z'] = toRad(clampedDeg);
        }
      }
    }
  }

  private evaluateConstraintTargetAngle(targetId: string, overrideJointId?: string, overrideDeg?: number): number {
    const cleanTargetId = targetId.endsWith('_joint') ? targetId : `${targetId}_joint`;
    if (overrideJointId && overrideJointId === cleanTargetId && overrideDeg !== undefined) {
      return overrideDeg;
    }
    const store = useViewerStore.getState();
    if (store.logicalTargets[cleanTargetId] !== undefined) {
      return store.logicalTargets[cleanTargetId];
    }
    const obj = this.loadedJoints[cleanTargetId];
    const jDef = this.JOINT_CONFIG.find(j => j.id === cleanTargetId);
    if (obj && jDef) {
      return toDeg(obj.rotation[jDef.axis as 'x' | 'y' | 'z']);
    }
    return 0;
  }

  private mapPiecewiseClamped(val: number, src: (number | string)[], dst: (number | string)[]): number {
    const numSrc = src.map(Number);
    const numDst = dst.map(Number);
    const len = Math.min(numSrc.length, numDst.length);
    if (len === 0) return val;
    if (len === 1) return numDst[0];

    if (val <= numSrc[0]) return numDst[0];
    if (val >= numSrc[len - 1]) return numDst[len - 1];

    for (let i = 0; i < len - 1; i++) {
      const s0 = numSrc[i], s1 = numSrc[i + 1];
      const d0 = numDst[i], d1 = numDst[i + 1];
      if (val >= s0 && val <= s1) {
        if (Math.abs(s1 - s0) < 1e-6) return d0;
        const t = (val - s0) / (s1 - s0);
        return d0 + (d1 - d0) * t;
      }
    }
    return numDst[len - 1];
  }

  public getDynamicLimits(config: JointConfig, overrideJointId?: string, overrideDeg?: number): [number, number] | null {
    if (!config.limits) return null;
    const baseMin = Number(config.limits[0]);
    const baseMax = Number(config.limits[1]);
    let effectiveMin = baseMin;
    let effectiveMax = baseMax;

    const anyConf = config as any;
    const rules = Array.isArray(anyConf.constraints) && anyConf.constraints.length > 0
      ? anyConf.constraints
      : (config.constraint ? [config.constraint] : []);

    for (const rule of rules) {
      if (!rule || !rule.target) continue;
      const targetVal = this.evaluateConstraintTargetAngle(rule.target, overrideJointId, overrideDeg);
      if (rule.minRef && Array.isArray(rule.minRef.src) && Array.isArray(rule.minRef.dst)) {
        const candidateMin = this.mapPiecewiseClamped(targetVal, rule.minRef.src, rule.minRef.dst);
        effectiveMin = Math.max(effectiveMin, candidateMin);
      }
      if (rule.maxRef && Array.isArray(rule.maxRef.src) && Array.isArray(rule.maxRef.dst)) {
        const candidateMax = this.mapPiecewiseClamped(targetVal, rule.maxRef.src, rule.maxRef.dst);
        effectiveMax = Math.min(effectiveMax, candidateMax);
      }
    }

    if (effectiveMin > effectiveMax) {
      const mid = (effectiveMin + effectiveMax) * 0.5;
      return [mid, mid];
    }
    return [Math.max(baseMin, effectiveMin), Math.min(baseMax, effectiveMax)];
  }

  public setJointRingFeedbackColor(jointId: string, type: 'normal' | 'limit' | 'collision') {
    const ring = this.jointRings[jointId];
    if (!ring || !ring.material) return;
    const colConf = this.configUrlParams?.visuals?.collision || DEFAULT_COLLISION_CONFIG;
    const mat = ring.material as THREE.MeshBasicMaterial;

    if (type === 'collision') {
      mat.color.set(resolveCssColor(colConf.collisionStopColor, 'var(--color-status-error)'));
    } else if (type === 'limit') {
      mat.color.set(resolveCssColor(colConf.limitReachColor, 'var(--color-status-warn)'));
    } else {
      const normalColor = new THREE.Color(resolveCssColor(this.configUrlParams?.visuals?.joint_rings?.color, 'var(--color-doosan-secondary)'));
      normalColor.multiplyScalar(1.8);
      mat.color.copy(normalColor);
    }
  }

  public initJointTelemetry() {
    this.jointTelemetry = {};
    for (const jDef of this.JOINT_CONFIG) {
      const deg = roundDeg(useViewerStore.getState().logicalTargets[jDef.id] ?? 0);
      const baseLimits: [number, number] | null = jDef.limits
        ? [roundDeg(Number(jDef.limits[0])), roundDeg(Number(jDef.limits[1]))]
        : null;
      const dyn = this.getDynamicLimits(jDef);
      const dynamicLimits: [number, number] | null = dyn
        ? [roundDeg(dyn[0]), roundDeg(dyn[1])]
        : null;

      this.jointTelemetry[jDef.id] = {
        id: jDef.id,
        label: jDef.label || jDef.id,
        axis: jDef.axis as 'x' | 'y' | 'z',
        currentDeg: deg,
        targetDeg: deg,
        baseLimits,
        dynamicLimits,
        recordedMin: deg,
        recordedMax: deg,
        isLimitReached: false,
        isColliding: false,
        collidingWith: null
      };
    }
    this.publishTelemetryToStore();
  }

  public syncAllJointTelemetry(activeJointId?: string, activeLimitReached = false, hitPair: [string, string] | null = null) {
    for (const jDef of this.JOINT_CONFIG) {
      const tele = this.jointTelemetry[jDef.id];
      if (!tele) continue;
      const targetDeg = roundDeg(useViewerStore.getState().logicalTargets[jDef.id] ?? 0);
      const dyn = this.getDynamicLimits(jDef);
      tele.targetDeg = targetDeg;
      tele.currentDeg = targetDeg;
      tele.dynamicLimits = dyn ? [roundDeg(dyn[0]), roundDeg(dyn[1])] : null;
      if (targetDeg < tele.recordedMin) tele.recordedMin = targetDeg;
      if (targetDeg > tele.recordedMax) tele.recordedMax = targetDeg;

      if (jDef.id === activeJointId) {
        tele.isLimitReached = activeLimitReached;
        tele.isColliding = Boolean(hitPair);
        tele.collidingWith = hitPair
          ? (hitPair[0] === jDef.id ? hitPair[1].replace('_joint', '') : hitPair[0].replace('_joint', ''))
          : null;
      } else if (dyn) {
        tele.isLimitReached = targetDeg <= dyn[0] + 0.05 || targetDeg >= dyn[1] - 0.05;
        tele.isColliding = false;
        tele.collidingWith = null;
      }
    }
    this.publishTelemetryToStore();
  }

  private publishTelemetryToStore() {
    if (typeof window !== 'undefined') {
      (window as any).__jointTelemetry = this.jointTelemetry;
      (window as any).__lastCollisionPair = this.lastCollisionPair;
    }
    useViewerStore.getState().setJointTelemetry({ ...this.jointTelemetry });
    useViewerStore.getState().setCollisionPair(this.lastCollisionPair);
  }

  // ============== INTERACTIONS ==============

  private setRingFade(id: string, targetOpacity: number) {
    const ring = this.jointRings[id];
    if (!ring) return;
    ring.visible = true;
    const currentOpacity = (ring.material as THREE.MeshBasicMaterial).opacity;
    this.ringFades[id] = {
      startTime: performance.now(),
      startOpacity: currentOpacity,
      targetOpacity: targetOpacity,
      duration: 200
    };
  }

  private applyContinuousRotation() {
    if (!this.activePress.id) return;

    const id = this.activePress.id;
    const config = this.JOINT_CONFIG.find(j => j.id === id);
    const obj = this.loadedJoints[id];
    if (!obj || !config) return;

    const delta = this.activePress.delta;
    const currentTargetDeg = useViewerStore.getState().logicalTargets[id] !== undefined
      ? useViewerStore.getState().logicalTargets[id]
      : toDeg(obj.rotation[config.axis as 'x' | 'y' | 'z']);
    let nextDeg = currentTargetDeg + delta;

    // 2축(upper)과 3축(arm_frame) 상호 연동 파트 식별
    const isCoupledPitch = id === 'upper_joint' || id === 'arm_frame_joint';
    const depJointId = isCoupledPitch
      ? (id === 'upper_joint' ? 'arm_frame_joint' : 'upper_joint')
      : null;
    const depDef = depJointId ? this.JOINT_CONFIG.find(j => j.id === depJointId) : null;
    const curDepDeg = depJointId ? (useViewerStore.getState().logicalTargets[depJointId] ?? 0) : 0;

    // [1] JSON limits 클램핑
    const dynamicLimits = this.getDynamicLimits(config);
    let isLimitReached = false;
    if (dynamicLimits && !this.isCalibrationBypass) {
      const [min, max] = dynamicLimits;
      if (nextDeg <= min) { nextDeg = min; isLimitReached = true; }
      if (nextDeg >= max) { nextDeg = max; isLimitReached = true; }
    }

    // [2] 선행 충돌 회피 솔버 (스위프 + 이진탐색 + 안전마진)
    let hitPair: [string, string] | null = null;
    let nextDepDeg = curDepDeg;

    if (isCoupledPitch && depDef && !this.isCalibrationBypass) {
      const computeDep = (primaryDeg: number): number => {
        const depLimits = this.getDynamicLimits(depDef, id, primaryDeg);
        let dep = curDepDeg;
        if (depLimits) {
          if (curDepDeg < depLimits[0]) dep = depLimits[0];
          else if (curDepDeg > depLimits[1]) dep = depLimits[1];
        }
        return dep;
      };

      const moveRes = this.solveCollisionFreeMove(
        id,
        currentTargetDeg,
        nextDeg,
        depJointId,
        curDepDeg,
        computeDep
      );
      nextDeg = moveRes.safeDeg;
      nextDepDeg = moveRes.safeDepDeg;
      hitPair = moveRes.hitPair;

      useViewerStore.getState().setLogicalTarget(id, nextDeg);
      useViewerStore.getState().setLogicalTarget(depJointId!, nextDepDeg);
      obj.rotation[config.axis as 'x' | 'y' | 'z'] = toRad(nextDeg);
      const depObj = this.loadedJoints[depJointId!];
      if (depObj && depDef) {
        depObj.rotation[depDef.axis as 'x' | 'y' | 'z'] = toRad(nextDepDeg);
      }
    } else {
      const moveRes = this.solveCollisionFreeMove(
        id,
        currentTargetDeg,
        nextDeg,
        null,
        0,
        () => 0
      );
      nextDeg = moveRes.safeDeg;
      hitPair = moveRes.hitPair;

      useViewerStore.getState().setLogicalTarget(id, nextDeg);
      obj.rotation[config.axis as 'x' | 'y' | 'z'] = toRad(nextDeg);

      if (!this.isCalibrationBypass) {
        this.enforceDependentJointLimits(id);
      }
    }

    this.lastCollisionPair = hitPair;

    const isHitOrLimit = Boolean(hitPair || isLimitReached);
    if (isHitOrLimit) {
      if (!this.wasLimitOrCollisionActive) {
        this.triggerViewerGlitch(0.2);
      }
      this.wasLimitOrCollisionActive = true;
    } else {
      this.wasLimitOrCollisionActive = false;
    }

    // 햅틱 및 피드백 링 처리
    if (hitPair) {
      if (!this.activePress.limitHit) {
        triggerHaptic([80, 50, 80]);
        useViewerStore.getState().setActivePress(id, delta, true);
      }
      this.setJointRingFeedbackColor(id, 'collision');
    } else if (isLimitReached) {
      if (!this.activePress.limitHit) {
        triggerHaptic([60, 40, 60]);
        useViewerStore.getState().setActivePress(id, delta, true);
      }
      this.setJointRingFeedbackColor(id, 'limit');
    } else {
      if (this.activePress.limitHit) {
        useViewerStore.getState().resetActivePressLimitHit();
      }
      this.setJointRingFeedbackColor(id, 'normal');
    }

    if (this.jointAnimations[id]) delete this.jointAnimations[id];

    this.syncAllJointTelemetry(id, isLimitReached, hitPair);
  }

  private updateRingFades() {
    const now = performance.now();
    for (let id in this.ringFades) {
      const fade = this.ringFades[id];
      const ring = this.jointRings[id];
      if (!ring) continue;

      const elapsed = now - fade.startTime;
      let t = Math.min(elapsed / fade.duration, 1.0);
      const easedT = this.easeInOutExpo(t);
      (ring.material as THREE.MeshBasicMaterial).opacity = fade.startOpacity + (fade.targetOpacity - fade.startOpacity) * easedT;

      if (t >= 1.0) {
        if (fade.targetOpacity === 0 && !this.configUrlParams?.visuals.debug) {
          ring.visible = false;
        }
        delete this.ringFades[id];
      }
    }
  }

  private updateJointAnimations() {
    const now = performance.now();
    this.JOINT_CONFIG.forEach(config => {
      const anim = this.jointAnimations[config.id];
      if (!anim) return;
      const obj = this.loadedJoints[config.id];
      if (!obj) return;
      const elapsed = now - anim.startTime;

      if (anim.showRing && this.jointRings[config.id]) {
        const ring = this.jointRings[config.id];
        const maxTargetOpacity = this.configUrlParams?.visuals.joint_rings.opacity || 1.0;
        const progress = Math.min(elapsed / anim.duration, 1.0);
        let currentAlpha = 0;
        if (progress < 0.2) {
          currentAlpha = (progress / 0.2) * maxTargetOpacity;
        } else if (progress > 0.8) {
          currentAlpha = ((1.0 - progress) / 0.2) * maxTargetOpacity;
        } else {
          currentAlpha = maxTargetOpacity;
        }
        (ring.material as THREE.MeshBasicMaterial).opacity = currentAlpha;
      }

      const axis = config.axis as 'x' | 'y' | 'z';
      if (elapsed >= anim.duration) {
        obj.rotation[axis] = anim.endRad;
        if (anim.showRing && this.jointRings[config.id] && !this.configUrlParams?.visuals.debug) {
          this.jointRings[config.id].visible = false;
          (this.jointRings[config.id].material as THREE.MeshBasicMaterial).opacity = 0;
        }
        delete this.jointAnimations[config.id];
        return;
      }
      const timeProgress = elapsed / anim.duration;
      const easedProgress = this.easeInOutExpo(timeProgress);
      const currentRad = anim.startRad + (anim.endRad - anim.startRad) * easedProgress;
      obj.rotation[axis] = currentRad;
    });
  }

  public resetAllJoints() {
    this.glitchEndTime = 0;
    this.wasLimitOrCollisionActive = false;
    if (this.viewerGlitchEffect) this.viewerGlitchEffect.setActive(false);
    const now = performance.now();
    this.JOINT_CONFIG.forEach(config => {
      const obj = this.loadedJoints[config.id];
      if (!obj) return;
      let currentDeg = useViewerStore.getState().logicalTargets[config.id] ?? 0;
      let targetDeg = 0;
      const limits = this.getDynamicLimits(config);
      if (limits === null) {
        targetDeg = Math.round(currentDeg / 360) * 360;
      } else {
        targetDeg = 0;
      }
      useViewerStore.getState().setLogicalTarget(config.id, targetDeg);
      this.jointAnimations[config.id] = {
        startTime: now,
        startRad: obj.rotation[config.axis as 'x' | 'y' | 'z'],
        endRad: THREE.MathUtils.degToRad(targetDeg),
        duration: 2000,
        showRing: false
      };
      this.setJointRingFeedbackColor(config.id, 'normal');
      if (this.jointRings[config.id] && !this.configUrlParams?.visuals.debug) {
        this.jointRings[config.id].visible = false;
      }
    });
    this.syncAllJointTelemetry();
  }

  public handleOrientation(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return;
    const beta = e.beta * Math.PI / 180, gamma = e.gamma * Math.PI / 180, alpha = (e.alpha || 0) * Math.PI / 180;
    // Update Zustand HUD
    useViewerStore.getState().updateGyro(e.beta, e.gamma, e.alpha || 0);

    const rawQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(beta, gamma, alpha, 'ZXY'));
    if (!this.smoothQ) { this.smoothQ = rawQ.clone(); this.lastQ = rawQ.clone(); return; }
    this.smoothQ.slerp(rawQ, 0.15);
    const delta = this.lastQ!.clone().invert().multiply(this.smoothQ);
    const MathClamped = Math.min(1, Math.max(-1, delta.w));
    const angle = 2 * Math.acos(MathClamped);
    if (angle > 0.0001) {
      const axis = new THREE.Vector3(delta.x, delta.y, delta.z).normalize();
      this.modelGroup!.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle * 3)); // sensitivity 3
    }
    this.lastQ = this.smoothQ.clone();
  }

  public handleMotion(e: DeviceMotionEvent) {
    const acc = e.accelerationIncludingGravity; if (!acc) return;
    const curTime = Date.now();
    if ((curTime - this.lastShakeTime) > 1000) {
      if ((Math.abs(this.lastX - acc.x!) + Math.abs(this.lastY - acc.y!) + Math.abs(this.lastZ - acc.z!)) > 20) {
        this.resetAllJoints();
        triggerHaptic([100, 50, 100]);
        this.lastShakeTime = curTime;
      }
      this.lastX = acc.x!; this.lastY = acc.y!; this.lastZ = acc.z!;
    }
  }

  public startMoving(id: string, delta: number) {
    useViewerStore.getState().setActivePress(id, delta, false);
    const maxOpacity = this.configUrlParams?.visuals.joint_rings.opacity || 1.0;
    this.setRingFade(id, maxOpacity);
  }

  public stopMoving(id: string) {
    const state = useViewerStore.getState();
    if (state.activePress.id === id) {
      state.setActivePress(null, 0, false);
      this.setRingFade(id, 0);
    }
    this.wasLimitOrCollisionActive = false;
  }

  public startAnimationLoop() {
    if (this.animationId !== null) return;

    // Bind Device Events here
    if (typeof window !== 'undefined') {
      window.addEventListener('deviceorientation', this.handleOrientationBound);
      window.addEventListener('devicemotion', this.handleMotionBound);
    }

    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
      if (!this.clock || !this.renderer || !this.scene || !this.camera || !this.modelGroup) return;
      this.clock.update();
      const delta = this.clock.getDelta();
      if (this.mixer) this.mixer.update(delta);

      this.applyContinuousRotation();
      this.updateRingFades();
      this.updateJointAnimations();
      this.updateLedBlink();
      this.updateDynamicPistons();
      // 관절 회전 직후 1프레임 지연 없이 동적 튜브 정점 버퍼 동기화
      this.updateDynamicHoses();

      const state = useViewerStore.getState();
      const currentZ = state.currentZoomPercent;
      const targetZ = state.targetZoomPercent;

      const nextCurrentZ = currentZ + (targetZ - currentZ) * 0.1;
      useViewerStore.getState().setCurrentZoom(nextCurrentZ);

      const zoomScale = Math.max(0.1, nextCurrentZ / 100);

      // kiosk 동일 방식: 카메라 거리 이동으로 줌 구현 (모델·바닥판 스케일 1 고정)
      // 카메라를 zoomScale 역수로 이동하면 모델+바닥판이 동일 비율로 자연 확대/축소됨
      this.camera.position.lerp(
        this._tempCamTarget.set(0, 0.5 / zoomScale, 1.5 / zoomScale),
        0.1
      );
      if (this.modelGroup.children.length > 0) {
        this.modelGroup.scale.setScalar(1);
      }

      this.modelGroup.quaternion.slerp(this.identity, 0.03);

      if (this.contactShadowFloor && this.renderer && this.scene) {
        if (this.contactShadowTargetJoint) {
          this.contactShadowTargetJoint.updateWorldMatrix(true, false);
          // 위치: base_joint 월드 위치 추종
          this.contactShadowTargetJoint.getWorldPosition(this._tempFloorPos);
          this.contactShadowFloor.group.position.copy(this._tempFloorPos);
          // 회전: modelGroup Quaternion만 추종 (관절 움직임 무관, 로봇 기울기만 반영)
          this.contactShadowFloor.group.quaternion.copy(this.modelGroup.quaternion);
        }
        this.contactShadowFloor.render(this.renderer, this.scene, this.modelGroup, this.jointRings);
      }

      const nowTime = performance.now();
      if (this.glitchEndTime > 0) {
        if (nowTime >= this.glitchEndTime) {
          this.glitchEndTime = 0;
          if (this.viewerGlitchEffect) {
            this.viewerGlitchEffect.setActive(false);
          }
        } else {
          if (this.viewerGlitchEffect) {
            this.viewerGlitchEffect.updateParameters('mild');
          }
        }
      }

      if (this.viewerComposer) {
        this.viewerComposer.render(delta);
      } else if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    };
    animate();
  }

  private updateLedBlink() {
    if (this.ledMaterials.length === 0) return;
    const ledConf = this.activeLedConfig;
    if (ledConf.enabled === false) return;
    const maxIntensity = Number(ledConf.emissiveIntensity ?? 1.5);
    const minIntensity = Number(ledConf.minIntensity ?? 0.0);
    const period = Math.max(0.05, Number(ledConf.blinkPeriod ?? 1.0));
    const t = (performance.now() * 0.001) % period;
    const phase = (t / period) * Math.PI * 2;
    const factor = ledConf.blinkMode === 'step'
      ? (t < period * 0.5 ? 1.0 : 0.0)
      : 0.5 * (1 - Math.cos(phase));
    const intensity = minIntensity + (maxIntensity - minIntensity) * factor;
    this._ledOffColor.set(resolveCssColor(ledConf.offColor, '#c8c8c8'));
    for (let i = 0; i < this.ledMaterials.length; i++) {
      const mat = this.ledMaterials[i];
      mat.emissiveIntensity = intensity;
      if (mat.color) {
        mat.color.copy(this._ledOffColor).lerp(this._ledBlackColor, factor);
      }
    }
  }

  public stopAnimationLoop() {
    this.ledMaterials = [];
    this.dynamicPistons = [];
    this.glitchEndTime = 0;
    this.wasLimitOrCollisionActive = false;
    if (this.viewerGlitchEffect) this.viewerGlitchEffect.setActive(false);
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.handleOrientationBound);
      window.removeEventListener('devicemotion', this.handleMotionBound);
    }
    this.clearDynamicHoses();
    if (this.contactShadowFloor) {
      this.contactShadowFloor.dispose();
      this.contactShadowFloor = null;
      this.contactShadowTargetJoint = null;
    }
    Object.values(this.partColliders).forEach(c => c.dispose());
    this.partColliders = {};
    this.activeCollisionPairs = [];
    this.pairMaskedTrianglesA.clear();
    this.pairMaskedTrianglesB.clear();
    this.currentModelRoot = null;
  }
}

export const threeEngine = new ThreeViewerEngine();
