import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type AtelierModelId = 'handbag' | 'sunhat' | 'perfume' | 'cake';
export type CameraPresetId = 'default' | 'closeup' | 'top';

interface AtelierShowroom3DProps {
  modelId: AtelierModelId;
  cameraPreset: CameraPresetId;
  autoRotate: boolean;
  onWebglError?: () => void;
}

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  default: { pos: [3.2, 2.25, 4.1], target: [0, 0.95, 0] },
  closeup: { pos: [1.55, 1.35, 2.25], target: [0, 1.0, 0] },
  top: { pos: [0.1, 4.4, 1.5], target: [0, 0.8, 0] },
};

function makeQuiltedLeatherTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5a1134';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle leather grain speckles
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,228,236,0.045)' : 'rgba(20,4,12,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Diamond quilted stitch lines
  ctx.strokeStyle = 'rgba(245, 223, 187, 0.35)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let offset = -512; offset <= 1024; offset += step) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + 512, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset, 512);
    ctx.lineTo(offset + 512, 0);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.5, 1.5);
  texture.anisotropy = Math.min(8, maxAniso);
  return texture;
}

function makeStrawWeaveTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e7cfa1';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(181, 140, 74, 0.25)' : 'rgba(255, 245, 225, 0.22)';
    ctx.fillRect(0, y, 512, 4);
  }
  for (let x = 0; x < 512; x += 12) {
    ctx.fillStyle = 'rgba(145, 108, 52, 0.14)';
    ctx.fillRect(x, 0, 3, 512);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.anisotropy = Math.min(8, maxAniso);
  return texture;
}

function makeFrostingTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#fff7f8');
  grad.addColorStop(0.5, '#fae3e8');
  grad.addColorStop(1, '#f5d0da');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 24; y < 512; y += 28) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y - 5, 340, y + 5, 512, y);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, maxAniso);
  return texture;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, 'rgba(65, 18, 40, 0.36)');
  grad.addColorStop(0.55, 'rgba(65, 18, 40, 0.14)');
  grad.addColorStop(1, 'rgba(65, 18, 40, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function groundGroupToFloor(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (Number.isFinite(box.min.y)) {
    group.position.y -= box.min.y;
  }
}

function buildHandbagModel(quiltedTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();

  const leatherMat = new THREE.MeshStandardMaterial({
    map: quiltedTex,
    roughness: 0.48,
    metalness: 0.08,
  });

  const satinTrimMat = new THREE.MeshStandardMaterial({
    color: 0x3b0922,
    roughness: 0.72,
    metalness: 0.04,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf0c982,
    metalness: 0.92,
    roughness: 0.2,
    anisotropy: 0.8,
    clearcoat: 0.3,
  });

  // Rounded handbag body via beveled ExtrudeGeometry
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.78, -0.52);
  bodyShape.lineTo(0.78, -0.52);
  bodyShape.quadraticCurveTo(0.88, -0.52, 0.86, -0.36);
  bodyShape.lineTo(0.76, 0.48);
  bodyShape.quadraticCurveTo(0.74, 0.58, 0.62, 0.58);
  bodyShape.lineTo(-0.62, 0.58);
  bodyShape.quadraticCurveTo(-0.74, 0.58, -0.76, 0.48);
  bodyShape.lineTo(-0.86, -0.36);
  bodyShape.quadraticCurveTo(-0.88, -0.52, -0.78, -0.52);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 4,
  });
  bodyGeo.center();
  const bodyMesh = new THREE.Mesh(bodyGeo, leatherMat);
  bodyMesh.position.y = 0.68;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Front envelope flap
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-0.74, 0.22);
  flapShape.lineTo(0.74, 0.22);
  flapShape.lineTo(0.68, -0.18);
  flapShape.quadraticCurveTo(0, -0.34, -0.68, -0.18);
  flapShape.closePath();

  const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  flapGeo.center();
  const flapMesh = new THREE.Mesh(flapGeo, leatherMat);
  flapMesh.position.set(0, 0.94, 0.34);
  flapMesh.castShadow = true;
  group.add(flapMesh);

  // Piping trim bar along bottom
  const basePlate = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.08, 0.62),
    satinTrimMat
  );
  basePlate.position.set(0, 0.1, 0);
  basePlate.castShadow = true;
  group.add(basePlate);

  // 4 bottom gold feet studs
  const studGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.05, 16);
  for (const sx of [-0.62, 0.62]) {
    for (const sz of [-0.2, 0.2]) {
      const stud = new THREE.Mesh(studGeo, goldMat);
      stud.position.set(sx, 0.035, sz);
      group.add(stud);
    }
  }

  // Gold turn-lock clasp
  const claspBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.19, 0.06), goldMat);
  claspBack.position.set(0, 0.72, 0.4);
  claspBack.castShadow = true;
  group.add(claspBack);

  const claspTurn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 20), goldMat);
  claspTurn.rotation.x = Math.PI / 2;
  claspTurn.position.set(0, 0.72, 0.44);
  group.add(claspTurn);

  // Arched leather top handle via TubeGeometry
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 1.24, 0),
    new THREE.Vector3(-0.34, 1.66, 0),
    new THREE.Vector3(0, 1.78, 0),
    new THREE.Vector3(0.34, 1.66, 0),
    new THREE.Vector3(0.46, 1.24, 0),
  ]);
  const handleMesh = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 28, 0.048, 12, false),
    satinTrimMat
  );
  handleMesh.castShadow = true;
  group.add(handleMesh);

  // Brushed gold handle rings
  const ringGeo = new THREE.TorusGeometry(0.07, 0.018, 12, 24);
  for (const rx of [-0.46, 0.46]) {
    const ring = new THREE.Mesh(ringGeo, goldMat);
    ring.position.set(rx, 1.24, 0);
    ring.rotation.y = Math.PI / 2;
    group.add(ring);
  }

  groundGroupToFloor(group);
  return group;
}

function buildSunhatModel(strawTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();

  const strawMat = new THREE.MeshStandardMaterial({
    map: strawTex,
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0x981652,
    roughness: 0.38,
    metalness: 0.12,
  });

  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff8f2,
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 0.9,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xecc478,
    metalness: 0.9,
    roughness: 0.22,
  });

  // Lathe profile for flowing Riviera sunhat (crown + gentle wave brim)
  const profile = [
    new THREE.Vector2(0.0, 0.96),
    new THREE.Vector2(0.46, 0.95),
    new THREE.Vector2(0.64, 0.84),
    new THREE.Vector2(0.68, 0.48),
    new THREE.Vector2(0.7, 0.34),
    new THREE.Vector2(1.05, 0.24),
    new THREE.Vector2(1.42, 0.14),
    new THREE.Vector2(1.56, 0.06),
  ];
  const hatGeo = new THREE.LatheGeometry(profile, 48);
  const hatMesh = new THREE.Mesh(hatGeo, strawMat);
  hatMesh.castShadow = true;
  hatMesh.receiveShadow = true;
  hatMesh.rotation.x = -0.12;
  hatMesh.position.y = 0.26;
  group.add(hatMesh);

  // Satin burgundy ribbon collar
  const ribbonGeo = new THREE.CylinderGeometry(0.705, 0.72, 0.16, 40, 1, true);
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.rotation.x = -0.12;
  ribbonMesh.position.set(0, 0.67, -0.05);
  group.add(ribbonMesh);

  // Ribbon bow loops on the right side
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.69, 0.64, 0.12);
  bowGroup.rotation.y = Math.PI * 0.42;
  bowGroup.rotation.x = -0.1;

  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 10, 22), ribbonMat);
    loop.position.x = side * 0.11;
    loop.scale.set(1.2, 0.68, 0.55);
    bowGroup.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 16), ribbonMat);
  bowGroup.add(knot);

  // Pearl & gold brooch center
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 16), pearlMat);
  pearl.position.set(0, 0, 0.045);
  bowGroup.add(pearl);

  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.01, 10, 20), goldMat);
  bezel.position.set(0, 0, 0.04);
  bowGroup.add(bezel);

  group.add(bowGroup);

  // Stand pedestal ring so the tilted hat rests gracefully on the showroom floor
  const standRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.24, 28),
    new THREE.MeshStandardMaterial({ color: 0x3b0922, roughness: 0.4, metalness: 0.2 })
  );
  standRing.position.y = 0.12;
  standRing.castShadow = true;
  group.add(standRing);

  groundGroupToFloor(group);
  return group;
}

function buildPerfumeModel(isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();

  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xfce7f0,
    roughness: 0.07,
    metalness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.86,
    transparent: isSoftwareGl,
    opacity: isSoftwareGl ? 0.68 : 1,
    ior: 1.52,
    thickness: 0.65,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });

  const essenceMat = new THREE.MeshStandardMaterial({
    color: 0xd96b96,
    roughness: 0.18,
    metalness: 0.06,
    emissive: 0x450b24,
    emissiveIntensity: 0.18,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4cf86,
    metalness: 0.94,
    roughness: 0.18,
    anisotropy: 0.8,
  });

  const ivoryPlaqueMat = new THREE.MeshStandardMaterial({
    color: 0xfaf0e2,
    roughness: 0.55,
    metalness: 0.05,
  });

  // Faceted crystal base profile
  const bottleProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.72, 0),
    new THREE.Vector2(0.78, 0.12),
    new THREE.Vector2(0.84, 0.95),
    new THREE.Vector2(0.68, 1.32),
    new THREE.Vector2(0.28, 1.44),
    new THREE.Vector2(0.28, 1.62),
  ];
  const outerBottle = new THREE.Mesh(new THREE.LatheGeometry(bottleProfile, 12), crystalMat);
  outerBottle.castShadow = true;
  outerBottle.receiveShadow = true;
  group.add(outerBottle);

  // Inner rose-champagne fragrance essence core
  const innerProfile = [
    new THREE.Vector2(0, 0.16),
    new THREE.Vector2(0.62, 0.16),
    new THREE.Vector2(0.68, 0.9),
    new THREE.Vector2(0.54, 1.18),
    new THREE.Vector2(0, 1.18),
  ];
  const innerEssence = new THREE.Mesh(new THREE.LatheGeometry(innerProfile, 12), essenceMat);
  group.add(innerEssence);

  // Atomizer neck collar + engraved flange
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.24, 24), goldMat);
  collar.position.y = 1.68;
  collar.castShadow = true;
  group.add(collar);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 12, 24), goldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.62;
  group.add(ring);

  // Faceted spherical crystal cap
  const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), goldMat);
  cap.position.y = 2.08;
  cap.castShadow = true;
  group.add(cap);

  // Front atelier gold-framed plaque
  const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.04), goldMat);
  plaqueFrame.position.set(0, 0.72, 0.79);
  group.add(plaqueFrame);

  const plaqueFace = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.05), ivoryPlaqueMat);
  plaqueFace.position.set(0, 0.72, 0.795);
  group.add(plaqueFace);

  groundGroupToFloor(group);
  return group;
}

function buildCakeModel(frostingTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2cb7c,
    metalness: 0.9,
    roughness: 0.22,
    anisotropy: 0.75,
  });

  const frostingMat = new THREE.MeshStandardMaterial({
    map: frostingTex,
    roughness: 0.56,
    metalness: 0.02,
  });

  const roseFrostingMat = new THREE.MeshStandardMaterial({
    color: 0xe69db3,
    roughness: 0.48,
    metalness: 0.04,
  });

  const berryMat = new THREE.MeshPhysicalMaterial({
    color: 0xa11748,
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.95,
  });

  // Pedestal cake stand (LatheGeometry)
  const standProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.52, 0),
    new THREE.Vector2(0.46, 0.08),
    new THREE.Vector2(0.14, 0.18),
    new THREE.Vector2(0.16, 0.36),
    new THREE.Vector2(1.12, 0.44),
    new THREE.Vector2(1.16, 0.49),
    new THREE.Vector2(0, 0.49),
  ];
  const stand = new THREE.Mesh(new THREE.LatheGeometry(standProfile, 36), goldMat);
  stand.castShadow = true;
  stand.receiveShadow = true;
  group.add(stand);

  // 3 Stacked tiers + piping rings
  const tiers = [
    { radius: 0.94, height: 0.46, yBottom: 0.49 },
    { radius: 0.68, height: 0.42, yBottom: 0.95 },
    { radius: 0.44, height: 0.36, yBottom: 1.37 },
  ];

  tiers.forEach((tier, idx) => {
    const cakeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(tier.radius, tier.radius * 1.02, tier.height, 36),
      idx === 1 ? roseFrostingMat : frostingMat
    );
    cakeMesh.position.y = tier.yBottom + tier.height / 2;
    cakeMesh.castShadow = true;
    cakeMesh.receiveShadow = true;
    group.add(cakeMesh);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(tier.radius * 0.99, 0.036, 10, 32),
      idx === 1 ? frostingMat : roseFrostingMat
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = tier.yBottom + 0.025;
    group.add(trimRing);
  });

  // Glazed berries cluster on top
  const berryGeo = new THREE.SphereGeometry(0.085, 16, 16);
  const berryOffsets: [number, number, number][] = [
    [0, 1.81, 0],
    [0.14, 1.78, 0.08],
    [-0.14, 1.78, 0.08],
    [0.02, 1.78, -0.15],
  ];
  berryOffsets.forEach(([bx, by, bz]) => {
    const berry = new THREE.Mesh(berryGeo, berryMat);
    berry.position.set(bx, by, bz);
    berry.scale.set(1, 1.16, 1);
    berry.castShadow = true;
    group.add(berry);
  });

  // Gold ribbon topper crest
  const topperRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 10, 24), goldMat);
  topperRing.position.set(0, 1.98, 0);
  group.add(topperRing);

  groundGroupToFloor(group);
  return group;
}

export function AtelierShowroom3D({
  modelId,
  cameraPreset,
  autoRotate,
  onWebglError,
}: AtelierShowroom3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const activePresetRef = useRef<CameraPresetId>(cameraPreset);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const onWebglErrorRef = useRef(onWebglError);
  const isPresetTransitionRef = useRef<boolean>(false);
  const setModelFnRef = useRef<((id: AtelierModelId) => void) | null>(null);
  const requestRenderFnRef = useRef<(() => void) | null>(null);

  activePresetRef.current = cameraPreset;
  autoRotateRef.current = autoRotate;
  onWebglErrorRef.current = onWebglError;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);
    const computeFov = (w: number, h: number) =>
      w < h ? Math.min(58, Math.round(40 * Math.max(1, (h / w) * 0.65))) : 40;

    // Probe WebGL context for software rasterizer and release immediately to save mobile contexts
    const probeCanvas = document.createElement('canvas');
    const probeGl =
      (probeCanvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!probeGl) {
      onWebglErrorRef.current?.();
      return;
    }

    let isSoftwareGl = false;
    try {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg
        ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(probeGl.getParameter(probeGl.RENDERER) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererStr);
    } catch {
      isSoftwareGl = false;
    } finally {
      try {
        probeGl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // ignore cleanup failure
      }
    }

    let renderer: THREE.WebGLRenderer;
    let envTarget: THREE.WebGLRenderTarget;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);
    } catch {
      onWebglErrorRef.current?.();
      return;
    }

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      onWebglErrorRef.current?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8f2f4);
    scene.fog = new THREE.FogExp2(0xf8f2f4, 0.03);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(computeFov(width, height), width / height, 0.1, 60);
    const initCam = CAMERA_PRESETS[activePresetRef.current];
    camera.position.set(...initCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initCam.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.75;
    controls.maxDistance = 7.2;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.enablePan = false;
    controls.update();

    // Lighting: warm key, cool sky/earth hemisphere, rose rim
    const hemiLight = new THREE.HemisphereLight(0xf3f5ff, 0x451c2d, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.25);
    keyLight.position.set(4.5, 6.2, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -2.8;
      keyLight.shadow.camera.right = 2.8;
      keyLight.shadow.camera.top = 2.8;
      keyLight.shadow.camera.bottom = -2.8;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffd6e5, 0.85);
    rimLight.position.set(-4.2, 3.0, -3.5);
    scene.add(rimLight);

    // Showroom studio floor + plinth + contact shadow disc
    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf4eaee,
      roughness: 0.9,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.14;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const plinthMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.84, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.08 })
    );
    plinthMesh.position.y = -0.07;
    plinthMesh.receiveShadow = true;
    scene.add(plinthMesh);

    const plinthGoldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.77, 0.016, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0xdfb976, metalness: 0.88, roughness: 0.24 })
    );
    plinthGoldRing.rotation.x = Math.PI / 2;
    plinthGoldRing.position.y = -0.005;
    scene.add(plinthGoldRing);

    const shadowTex = makeContactShadowTexture();
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    scene.add(shadowDisc);

    // Build all 4 boutique hero models once and switch cleanly
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const quiltedTex = makeQuiltedLeatherTexture(maxAniso);
    const strawTex = makeStrawWeaveTexture(maxAniso);
    const frostingTex = makeFrostingTexture(maxAniso);

    const models: Record<AtelierModelId, THREE.Group> = {
      handbag: buildHandbagModel(quiltedTex),
      sunhat: buildSunhatModel(strawTex),
      perfume: buildPerfumeModel(isSoftwareGl),
      cake: buildCakeModel(frostingTex),
    };

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    let currentGroup: THREE.Group | null = null;
    const setModel = (id: AtelierModelId) => {
      if (currentGroup) {
        stageGroup.remove(currentGroup);
      }
      currentGroup = models[id];
      stageGroup.add(currentGroup);
    };
    setModel(modelId);
    setModelFnRef.current = setModel;

    // Interacting stops camera preset damp glide
    const onControlStart = () => {
      isPresetTransitionRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // Paced render loop with idle frame suppression
    let rafId = 0;
    let dirtyFrames = 4;
    let prevTime = performance.now();

    const requestRender = () => {
      dirtyFrames = Math.max(dirtyFrames, 3);
      if (!rafId) {
        prevTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    requestRenderFnRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    const tick = (now: number) => {
      rafId = 0;
      const dt = Math.min((now - prevTime) / 1000, 0.1);
      prevTime = now;

      let keepAnimating = false;

      if (autoRotateRef.current) {
        stageGroup.rotation.y += dt * 0.42;
        keepAnimating = true;
      }

      if (isPresetTransitionRef.current) {
        const preset = CAMERA_PRESETS[activePresetRef.current];
        const lambda = 6.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, preset.pos[0], lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, preset.pos[1], lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, preset.pos[2], lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, preset.target[0], lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, preset.target[1], lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, preset.target[2], lambda, dt);

        const dist =
          Math.abs(camera.position.x - preset.pos[0]) +
          Math.abs(camera.position.y - preset.pos[1]) +
          Math.abs(camera.position.z - preset.pos[2]);
        if (dist < 0.015) {
          isPresetTransitionRef.current = false;
        } else {
          keepAnimating = true;
        }
      }

      if (controls.update()) {
        keepAnimating = true;
      }

      renderer.render(scene, camera);

      if (keepAnimating || dirtyFrames > 0) {
        dirtyFrames = Math.max(0, dirtyFrames - 1);
        rafId = window.requestAnimationFrame(tick);
      }
    };

    requestRender();

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 300);
      const h = Math.max(container.clientHeight, 300);
      camera.fov = computeFov(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', requestRender);
      controls.dispose();

      // Dispose all geometries and materials across all built models and studio floor
      const disposeGroup = (obj: THREE.Object3D) => {
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((m) => m.dispose());
          }
        });
      };
      (Object.values(models) as THREE.Group[]).forEach(disposeGroup);
      disposeGroup(scene);

      quiltedTex.dispose();
      strawTex.dispose();
      frostingTex.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    setModelFnRef.current?.(modelId);
    requestRenderFnRef.current?.();
  }, [modelId]);

  useEffect(() => {
    isPresetTransitionRef.current = true;
    requestRenderFnRef.current?.();
  }, [cameraPreset]);

  useEffect(() => {
    requestRenderFnRef.current?.();
  }, [autoRotate]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
      aria-label="Kanvas 3D Interaktif Bunawan Atelier"
    />
  );
}
