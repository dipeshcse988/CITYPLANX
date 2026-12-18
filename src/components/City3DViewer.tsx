import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Map as MapIcon,
  Moon,
  RotateCcw,
  Sun,
  Sunrise,
  X,
} from "lucide-react";
import { ZONE_TYPE_META } from "../data/sampleCities";
import type { CityAnalytics, CityProject, CityZone, ZoneType } from "../types/city";

export type LightingMood = "day" | "sunset" | "night";
export type CameraPreset = "isometric" | "top" | "flyover";

interface City3DViewerProps {
  city: CityProject;
  analytics: CityAnalytics;
  selectedZoneId?: string | null;
  onSelectZone?: (id: string | null) => void;
  onEditIn2D?: (zoneId?: string | null) => void;
  compact?: boolean;
  heightClass?: string;
}

const CELL = 2.0; // 1 grid cell (1 ha) = 2x2 Three.js world units
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false });
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "") : "";
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return isSoft;
  } catch {
    return true;
  }
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createWindowTextures(
  variant: "commercial" | "residential" | "hospital",
  maxAniso: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 128;
  const h = 128;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext("2d")!;

  const emCanvas = document.createElement("canvas");
  emCanvas.width = w;
  emCanvas.height = h;
  const eCtx = emCanvas.getContext("2d")!;

  const rng = makeRng(hashSeed(variant));

  if (variant === "commercial") {
    cCtx.fillStyle = "#2b4263";
    cCtx.fillRect(0, 0, w, h);
    eCtx.fillStyle = "#000000";
    eCtx.fillRect(0, 0, w, h);
    const cols = 8;
    const rows = 12;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = rng() > 0.36;
        cCtx.fillStyle = lit ? "#85b9e8" : "#3a5a82";
        cCtx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 3.5);
        if (lit) {
          eCtx.fillStyle = rng() > 0.35 ? "#ffdca8" : "#9bd4ff";
          eCtx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 3.5);
        }
      }
    }
  } else if (variant === "residential") {
    cCtx.fillStyle = "#d9d4cb";
    cCtx.fillRect(0, 0, w, h);
    eCtx.fillStyle = "#000000";
    eCtx.fillRect(0, 0, w, h);
    const cols = 4;
    const rows = 6;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      // Subtle floor slab band
      cCtx.fillStyle = "#c4bfb5";
      cCtx.fillRect(0, r * ch, w, 2);
      for (let c = 0; c < cols; c++) {
        const lit = rng() > 0.42;
        cCtx.fillStyle = lit ? "#4c7296" : "#2f475e";
        cCtx.fillRect(c * cw + 5, r * ch + 5, cw - 10, ch - 9);
        if (lit) {
          eCtx.fillStyle = rng() > 0.2 ? "#ffcf8c" : "#fff1cc";
          eCtx.fillRect(c * cw + 5, r * ch + 5, cw - 10, ch - 9);
        }
      }
    }
  } else {
    cCtx.fillStyle = "#e8eff5";
    cCtx.fillRect(0, 0, w, h);
    eCtx.fillStyle = "#000000";
    eCtx.fillRect(0, 0, w, h);
    const cols = 6;
    const rows = 6;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      cCtx.fillStyle = "#cfdbe8";
      cCtx.fillRect(0, r * ch, w, 2.5);
      for (let c = 0; c < cols; c++) {
        cCtx.fillStyle = "#5c92b8";
        cCtx.fillRect(c * cw + 3, r * ch + 5, cw - 6, ch - 8);
        if (rng() > 0.28) {
          eCtx.fillStyle = "#d9f3ff";
          eCtx.fillRect(c * cw + 3, r * ch + 5, cw - 6, ch - 8);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(4, maxAniso);

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = Math.min(4, maxAniso);

  return { map, emissiveMap };
}

function createCrossTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#dce5ee";
  ctx.fillRect(0, 0, size, size);
  // Helipad circle
  ctx.strokeStyle = "#52657a";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 46, 0, Math.PI * 2);
  ctx.stroke();
  // Red medical cross
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(size / 2 - 11, size / 2 - 30, 22, 60);
  ctx.fillRect(size / 2 - 30, size / 2 - 11, 60, 22);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function createWaterNormalTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1b76a8";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = i % 2 === 0 ? "rgba(186,230,253,0.28)" : "rgba(14,116,144,0.3)";
    ctx.lineWidth = 2;
    const y = (i / 16) * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.3, y + 3, size * 0.7, y - 3, size, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function getZoneEstimate(zone: CityZone): { label: string; value: string } {
  const ha = zone.w * zone.h;
  const mult = zone.density === "low" ? 0.65 : zone.density === "high" ? 1.55 : 1.0;
  if (zone.type === "residential") {
    const pop = ha * (zone.density === "low" ? 140 : zone.density === "high" ? 620 : 320);
    return { label: "Estimated homes", value: `${pop.toLocaleString()} people` };
  }
  if (zone.type === "commercial") {
    const jobs = ha * (zone.density === "low" ? 160 : zone.density === "high" ? 720 : 360);
    return { label: "Office & shop jobs", value: `${jobs.toLocaleString()} jobs` };
  }
  if (zone.type === "industrial") {
    const jobs = ha * (zone.density === "low" ? 80 : zone.density === "high" ? 290 : 160);
    return { label: "Factory & tech jobs", value: `${jobs.toLocaleString()} jobs` };
  }
  if (zone.type === "hospital") {
    return { label: "Hospital beds", value: `${Math.round(ha * 180 * mult)} beds` };
  }
  if (zone.type === "education") {
    return { label: "Student seats", value: `${Math.round(ha * 950 * mult).toLocaleString()} seats` };
  }
  if (zone.type === "park") {
    return { label: "Green space", value: `${ha} ha (${(ha * 10000).toLocaleString()} m²)` };
  }
  return { label: "Land size", value: `${ha} ha (${(ha * 0.01).toFixed(2)} km²)` };
}

function computeCameraPreset(
  preset: CameraPreset,
  gridCols: number,
  gridRows: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
) {
  const spanW = gridCols * CELL;
  const spanD = gridRows * CELL;
  const diag = Math.hypot(spanW, spanD);
  outTarget.set(0, 0.5, 0);
  if (preset === "top") {
    outPos.set(0, diag * 0.92, 0.01);
  } else if (preset === "flyover") {
    outPos.set(spanW * 0.56, diag * 0.22, spanD * 0.62);
    outTarget.set(0, 1.4, -1.5);
  } else {
    // Crisp isometric hero angle showcasing the whole city clearly
    outPos.set(spanW * 0.62, diag * 0.52, spanD * 0.78);
  }
}

export const City3DViewer: React.FC<City3DViewerProps> = ({
  city,
  analytics,
  selectedZoneId = null,
  onSelectZone,
  onEditIn2D,
  compact = false,
  heightClass,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mood, setMood] = useState<LightingMood>("day");
  const [heightScale, setHeightScale] = useState<number>(1.0);
  const [showOutlines, setShowOutlines] = useState<boolean>(true);
  const [controlsOpen, setControlsOpen] = useState<boolean>(!compact);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(selectedZoneId);
  const [activePreset, setActivePreset] = useState<CameraPreset>("isometric");
  const [webglError, setWebglError] = useState<string | null>(null);

  const effectiveSelectedId = onSelectZone ? selectedZoneId : internalSelectedId;
  const handleSelectZoneRef = useRef<(id: string | null) => void>(() => {});
  handleSelectZoneRef.current = (id: string | null) => {
    if (onSelectZone) onSelectZone(id);
    else setInternalSelectedId(id);
  };

  // Refs to trigger live updates without rebuilding WebGL context
  const applyMoodRef = useRef<(m: LightingMood) => void>(() => {});
  const applyHeightRef = useRef<(s: number) => void>(() => {});
  const applyOutlinesRef = useRef<(show: boolean) => void>(() => {});
  const applySelectedRef = useRef<(id: string | null) => void>(() => {});
  const applyPresetRef = useRef<(p: CameraPreset, instant?: boolean) => void>(() => {});

  const selectedZone = useMemo(
    () => city.zones.find((z) => z.id === effectiveSelectedId) ?? null,
    [city.zones, effectiveSelectedId]
  );

  // Keyboard shortcut 'H' to toggle dock visibility
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      if (e.key === "h" || e.key === "H") {
        setControlsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Build & manage Three.js scene lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      setWebglError("3D view requires WebGL support in your browser.");
      return;
    }

    setWebglError(null);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;

    const fog = new THREE.FogExp2(0xcfe2f5, 0.0046);
    scene.fog = fog;
    scene.background = new THREE.Color(0xcfe2f5);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 420);
    computeCameraPreset("isometric", city.gridCols, city.gridRows, _camGoalPos, _camGoalTarget);
    camera.position.copy(_camGoalPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_camGoalTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 14;
    controls.maxDistance = 135;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.update();

    // Lighting rig
    const hemi = new THREE.HemisphereLight(0xdff0ff, 0x475569, 0.92);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sun.position.set(36, 56, 30);
    sun.castShadow = !isSoftwareGl;
    if (sun.castShadow) {
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 160;
      sun.shadow.camera.left = -36;
      sun.shadow.camera.right = 36;
      sun.shadow.camera.top = 30;
      sun.shadow.camera.bottom = -30;
      sun.shadow.bias = -0.0006;
    }
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x8ec5ff, 0.72);
    rim.position.set(-40, 24, -36);
    scene.add(rim);

    // Track disposable resources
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

    // Shared procedural textures
    const commTex = createWindowTextures("commercial", maxAniso);
    const resTex = createWindowTextures("residential", maxAniso);
    const hospTex = createWindowTextures("hospital", maxAniso);
    const crossTex = createCrossTexture(maxAniso);
    const waterTex = createWaterNormalTexture(maxAniso);
    trackTex(commTex.map);
    trackTex(commTex.emissiveMap);
    trackTex(resTex.map);
    trackTex(resTex.emissiveMap);
    trackTex(hospTex.map);
    trackTex(hospTex.emissiveMap);
    trackTex(crossTex);
    trackTex(waterTex);

    // Shared materials (varied roughness/metalness)
    const commGlassMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: commTex.map,
        emissiveMap: commTex.emissiveMap,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.04,
        roughness: 0.24,
        metalness: 0.62,
      })
    );
    const resWallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: resTex.map,
        emissiveMap: resTex.emissiveMap,
        emissive: new THREE.Color(0xffdfa8),
        emissiveIntensity: 0.05,
        roughness: 0.72,
        metalness: 0.06,
      })
    );
    const hospWallMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: hospTex.map,
        emissiveMap: hospTex.emissiveMap,
        emissive: new THREE.Color(0xcdefff),
        emissiveIntensity: 0.08,
        roughness: 0.38,
        metalness: 0.14,
      })
    );
    const crossMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: crossTex,
        roughness: 0.55,
        metalness: 0.05,
      })
    );
    const podiumMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc8d0da,
        roughness: 0.78,
        metalness: 0.08,
      })
    );
    const roofDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4858,
        roughness: 0.82,
        metalness: 0.12,
      })
    );
    const warmRoofMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9c5a44,
        roughness: 0.85,
        metalness: 0.04,
      })
    );
    const eduWallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeadfce,
        roughness: 0.74,
        metalness: 0.04,
      })
    );
    const eduAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b5998,
        roughness: 0.5,
        metalness: 0.2,
      })
    );
    const indWallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8b98a8,
        roughness: 0.68,
        metalness: 0.34,
      })
    );
    const indRoofMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c6b7c,
        roughness: 0.56,
        metalness: 0.48,
      })
    );
    const solarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x16386b,
        roughness: 0.22,
        metalness: 0.78,
      })
    );
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a3340,
        roughness: 0.88,
        metalness: 0.06,
      })
    );
    const markingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        emissive: new THREE.Color(0xe2e8f0),
        emissiveIntensity: 0.08,
        roughness: 0.7,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const railLightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: new THREE.Color(0x38bdf8),
        emissiveIntensity: 0.25,
        roughness: 0.3,
        metalness: 0.3,
      })
    );
    const parkGrassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4ca662,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const pathMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8d2c3,
        roughness: 0.86,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const waterMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: waterTex,
        color: 0x268bc2,
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      })
    );
    const seawallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb7c2ce,
        roughness: 0.82,
        metalness: 0.08,
      })
    );
    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4c35,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const foliageMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.0,
      })
    );

    const terrainMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8ea396,
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    const cityBaseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb6c0cb,
        roughness: 0.86,
        metalness: 0.04,
      })
    );

    const spanW = city.gridCols * CELL;
    const spanD = city.gridRows * CELL;

    // Extended natural surrounding terrain skirt (no floating void slab!)
    const skirtGeo = trackGeo(new THREE.PlaneGeometry(360, 360));
    const skirt = new THREE.Mesh(skirtGeo, terrainMat);
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = -0.18;
    skirt.receiveShadow = true;
    scene.add(skirt);

    // Subtle city masterplan ground apron sitting flush on terrain
    const deckGeo = trackGeo(new THREE.BoxGeometry(spanW + 1.4, 0.22, spanD + 1.4));
    const deck = new THREE.Mesh(deckGeo, cityBaseMat);
    deck.position.y = -0.11;
    deck.receiveShadow = true;
    scene.add(deck);

    // Crisp planning grid lines on top of base deck
    const gridPts: number[] = [];
    for (let cx = 0; cx <= city.gridCols; cx++) {
      const gx = -spanW / 2 + cx * CELL;
      gridPts.push(gx, 0.015, -spanD / 2, gx, 0.015, spanD / 2);
    }
    for (let rz = 0; rz <= city.gridRows; rz++) {
      const gz = -spanD / 2 + rz * CELL;
      gridPts.push(-spanW / 2, 0.015, gz, spanW / 2, 0.015, gz);
    }
    const gridGeo = trackGeo(new THREE.BufferGeometry());
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridPts, 3));
    const gridLines = new THREE.LineSegments(
      gridGeo,
      trackMat(new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.28 }))
    );
    scene.add(gridLines);

    // Reusable unit box & cylinder primitives
    const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const unitCyl = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
    const unitCone = trackGeo(new THREE.ConeGeometry(0.7, 1, 4));
    unitCone.rotateY(Math.PI / 4);

    // Collect interactive zone groups & instanced tree placements
    const pickableMeshes: THREE.Object3D[] = [];
    const zoneScalableGroups: THREE.Group[] = [];
    const outlineLines: THREE.LineSegments[] = [];
    const highlightBoxes = new Map<string, THREE.LineSegments>();

    const treeTransforms: Array<{ x: number; z: number; scale: number; tint: number }> = [];

    const padColors: Record<ZoneType, number> = {
      residential: 0xd0d8df,
      commercial: 0x9aaec2,
      industrial: 0x808c99,
      education: 0xc8d8c2,
      hospital: 0xd5dfe8,
      park: 0x4ca662,
      transport: 0x2a3340,
      water: 0x268bc2,
    };

    const addPart = (
      parent: THREE.Group,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      px: number,
      pyBottom: number,
      pz: number,
      sx: number,
      sy: number,
      sz: number,
      cast = true
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(px, pyBottom + sy / 2, pz);
      mesh.castShadow = cast && !isSoftwareGl;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    for (const zone of city.zones) {
      const zw = zone.w * CELL;
      const zd = zone.h * CELL;
      const cx = -spanW / 2 + (zone.x + zone.w / 2) * CELL;
      const cz = -spanD / 2 + (zone.y + zone.h / 2) * CELL;
      const rng = makeRng(hashSeed(zone.id + zone.name));
      const dMult = zone.density === "high" ? 1.55 : zone.density === "low" ? 0.65 : 1.0;

      const zoneGroup = new THREE.Group();
      zoneGroup.position.set(cx, 0, cz);
      zoneGroup.userData.zoneId = zone.id;
      scene.add(zoneGroup);

      // Base parcel pad
      const padH = zone.type === "water" ? 0.04 : 0.1;
      const padMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: padColors[zone.type],
          roughness: zone.type === "water" ? 0.2 : 0.88,
          metalness: zone.type === "water" ? 0.1 : 0.04,
        })
      );
      const pad = addPart(
        zoneGroup,
        unitBox,
        zone.type === "park" ? parkGrassMat : zone.type === "water" ? waterMat : zone.type === "transport" ? roadMat : padMat,
        0,
        zone.type === "water" ? -0.06 : 0,
        0,
        zw - 0.06,
        padH,
        zd - 0.06,
        false
      );
      pad.userData.zoneId = zone.id;
      pickableMeshes.push(pad);

      // Crisp zone perimeter outline (toggleable)
      const outlineGeo = trackGeo(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(zw - 0.02, 0.18, zd - 0.02))
      );
      const outlineMat = trackMat(
        new THREE.LineBasicMaterial({
          color: new THREE.Color(ZONE_TYPE_META[zone.type].color),
          transparent: true,
          opacity: 0.72,
        })
      );
      const outline = new THREE.LineSegments(outlineGeo, outlineMat);
      outline.position.y = 0.09;
      zoneGroup.add(outline);
      outlineLines.push(outline);

      // Selection highlight frame
      const selGeo = trackGeo(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(zw + 0.18, 0.45, zd + 0.18))
      );
      const selMat = trackMat(new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
      const selBox = new THREE.LineSegments(selGeo, selMat);
      selBox.position.y = 0.24;
      selBox.visible = zone.id === effectiveSelectedId;
      zoneGroup.add(selBox);
      highlightBoxes.set(zone.id, selBox);

      // Container for vertical architectural massing (scaled by Height slider)
      const bGroup = new THREE.Group();
      bGroup.position.y = 0.1;
      bGroup.userData.zoneId = zone.id;
      zoneGroup.add(bGroup);
      zoneScalableGroups.push(bGroup);

      if (zone.type === "residential") {
        const cols = Math.max(1, Math.min(5, Math.floor(zw / 2.2)));
        const rows = Math.max(1, Math.min(5, Math.floor(zd / 2.2)));
        const stepX = (zw - 0.5) / cols;
        const stepZ = (zd - 0.5) / rows;
        for (let ix = 0; ix < cols; ix++) {
          for (let iz = 0; iz < rows; iz++) {
            const bx = -((cols - 1) * stepX) / 2 + ix * stepX + (rng() - 0.5) * 0.18;
            const bz = -((rows - 1) * stepZ) / 2 + iz * stepZ + (rng() - 0.5) * 0.18;
            const bw = Math.max(0.75, stepX * (0.58 + rng() * 0.16));
            const bd = Math.max(0.75, stepZ * (0.58 + rng() * 0.16));
            const bh = (zone.density === "high" ? 2.6 + rng() * 2.4 : zone.density === "low" ? 0.85 + rng() * 0.45 : 1.45 + rng() * 1.15);

            // Podium + body
            addPart(bGroup, unitBox, podiumMat, bx, 0, bz, bw * 1.06, 0.25, bd * 1.06).userData.zoneId = zone.id;
            const body = addPart(bGroup, unitBox, resWallMat, bx, 0.25, bz, bw, bh, bd);
            body.userData.zoneId = zone.id;
            pickableMeshes.push(body);

            if (zone.density === "low") {
              addPart(bGroup, unitCone, warmRoofMat, bx, 0.25 + bh, bz, bw * 0.9, 0.48, bd * 0.9);
            } else if (zone.density === "high") {
              // Upper setback + rooftop crown
              addPart(bGroup, unitBox, resWallMat, bx, 0.25 + bh, bz, bw * 0.72, bh * 0.26, bd * 0.72);
              addPart(bGroup, unitBox, roofDarkMat, bx, 0.25 + bh * 1.26, bz, bw * 0.76, 0.1, bd * 0.76);
            } else {
              addPart(bGroup, unitBox, roofDarkMat, bx, 0.25 + bh, bz, bw * 0.95, 0.1, bd * 0.95);
              addPart(bGroup, unitBox, podiumMat, bx + bw * 0.18, 0.35 + bh, bz, 0.28, 0.22, 0.28);
            }
          }
        }
        // Small courtyard trees inside residential zones
        const treeCount = Math.min(6, Math.max(1, Math.floor((zone.w * zone.h) / 5)));
        for (let t = 0; t < treeCount; t++) {
          treeTransforms.push({
            x: cx + (rng() - 0.5) * (zw - 0.9),
            z: cz + (rng() - 0.5) * (zd - 0.9),
            scale: 0.48 + rng() * 0.18,
            tint: 0.88 + rng() * 0.22,
          });
        }
      } else if (zone.type === "commercial") {
        const cols = Math.max(1, Math.min(4, Math.floor(zw / 2.4)));
        const rows = Math.max(1, Math.min(4, Math.floor(zd / 2.4)));
        const stepX = (zw - 0.6) / cols;
        const stepZ = (zd - 0.6) / rows;
        for (let ix = 0; ix < cols; ix++) {
          for (let iz = 0; iz < rows; iz++) {
            const bx = -((cols - 1) * stepX) / 2 + ix * stepX;
            const bz = -((rows - 1) * stepZ) / 2 + iz * stepZ;
            const bw = Math.max(1.0, stepX * (0.62 + rng() * 0.14));
            const bd = Math.max(1.0, stepZ * (0.62 + rng() * 0.14));
            const bh = (2.8 + rng() * 3.8) * Math.min(1.5, dMult * 0.85 + 0.35);

            // Retail podium base
            addPart(bGroup, unitBox, podiumMat, bx, 0, bz, bw * 1.12, 0.55, bd * 1.12).userData.zoneId = zone.id;
            const tower = addPart(bGroup, unitBox, commGlassMat, bx, 0.55, bz, bw, bh, bd);
            tower.userData.zoneId = zone.id;
            pickableMeshes.push(tower);

            // Stepped upper crown
            const tierH = bh * 0.28;
            addPart(bGroup, unitBox, commGlassMat, bx, 0.55 + bh, bz, bw * 0.72, tierH, bd * 0.72);
            // Rooftop parapet trim + mechanical core
            addPart(bGroup, unitBox, railLightMat, bx, 0.55 + bh + tierH, bz, bw * 0.75, 0.12, bd * 0.75);
            if (rng() > 0.45) {
              addPart(bGroup, unitCyl, podiumMat, bx, 0.67 + bh + tierH, bz, 0.12, 1.4 + rng() * 0.8, 0.12);
            }
          }
        }
      } else if (zone.type === "industrial") {
        const cols = Math.max(1, Math.min(3, Math.floor(zw / 3.0)));
        const rows = Math.max(1, Math.min(3, Math.floor(zd / 3.0)));
        const stepX = (zw - 0.6) / cols;
        const stepZ = (zd - 0.6) / rows;
        for (let ix = 0; ix < cols; ix++) {
          for (let iz = 0; iz < rows; iz++) {
            const bx = -((cols - 1) * stepX) / 2 + ix * stepX;
            const bz = -((rows - 1) * stepZ) / 2 + iz * stepZ;
            const bw = stepX * 0.76;
            const bd = stepZ * 0.72;
            const bh = 1.05 + rng() * 0.6;
            const bay = addPart(bGroup, unitBox, indWallMat, bx, 0, bz, bw, bh, bd);
            bay.userData.zoneId = zone.id;
            pickableMeshes.push(bay);

            // Roof monitor / sawtooth strip + solar panels
            addPart(bGroup, unitBox, indRoofMat, bx, bh, bz, bw * 1.02, 0.14, bd * 1.02);
            addPart(bGroup, unitBox, solarMat, bx - bw * 0.18, bh + 0.14, bz, bw * 0.45, 0.08, bd * 0.58);
            // Exhaust stack / silo on industrial bays
            addPart(bGroup, unitCyl, podiumMat, bx + bw * 0.3, 0, bz - bd * 0.25, 0.32, bh + 1.05, 0.32);
          }
        }
      } else if (zone.type === "education") {
        // Campus quad courtyard + main academic hall + landmark clock tower
        const quadW = zw * 0.76;
        const quadD = zd * 0.76;
        addPart(zoneGroup, unitBox, parkGrassMat, 0, 0.09, 0, quadW * 0.58, 0.06, quadD * 0.58, false);
        const wingH = 1.25;
        const mainHall = addPart(bGroup, unitBox, eduWallMat, 0, 0, -quadD * 0.34, quadW, wingH * 1.2, Math.max(0.95, quadD * 0.28));
        mainHall.userData.zoneId = zone.id;
        pickableMeshes.push(mainHall);
        addPart(bGroup, unitBox, eduAccentMat, 0, wingH * 1.2, -quadD * 0.34, quadW * 1.03, 0.16, Math.max(1.02, quadD * 0.3));

        // Side wings
        addPart(bGroup, unitBox, eduWallMat, -quadW * 0.36, 0, quadD * 0.06, Math.max(0.8, quadW * 0.24), wingH, quadD * 0.54);
        addPart(bGroup, unitBox, warmRoofMat, -quadW * 0.36, wingH, quadD * 0.06, Math.max(0.84, quadW * 0.26), 0.14, quadD * 0.56);
        addPart(bGroup, unitBox, eduWallMat, quadW * 0.36, 0, quadD * 0.06, Math.max(0.8, quadW * 0.24), wingH, quadD * 0.54);
        addPart(bGroup, unitBox, warmRoofMat, quadW * 0.36, wingH, quadD * 0.06, Math.max(0.84, quadW * 0.26), 0.14, quadD * 0.56);

        // Clock tower
        addPart(bGroup, unitBox, eduWallMat, -quadW * 0.18, 0, -quadD * 0.34, 0.72, 2.9, 0.72);
        addPart(bGroup, unitCone, eduAccentMat, -quadW * 0.18, 2.9, -quadD * 0.34, 0.65, 0.85, 0.65);
      } else if (zone.type === "hospital") {
        // Podium + clean white wing + glowing medical cross helipad
        const pw = zw * 0.82;
        const pd = zd * 0.82;
        const podium = addPart(bGroup, unitBox, hospWallMat, 0, 0, 0, pw, 1.0, pd);
        podium.userData.zoneId = zone.id;
        pickableMeshes.push(podium);

        const towerH = Math.min(3.4, 2.0 * dMult);
        const ward = addPart(bGroup, unitBox, hospWallMat, 0, 1.0, -pd * 0.08, pw * 0.64, towerH, pd * 0.62);
        ward.userData.zoneId = zone.id;
        pickableMeshes.push(ward);

        // Helipad with crisp red cross decal on top of ward wing
        addPart(bGroup, unitBox, crossMat, 0, 1.0 + towerH, -pd * 0.08, Math.min(1.65, pw * 0.52), 0.08, Math.min(1.65, pd * 0.5), false);
        // Entrance canopy with soft cyan medical strip
        addPart(bGroup, unitBox, railLightMat, 0, 0.42, pd * 0.46, pw * 0.42, 0.12, 0.34);
      } else if (zone.type === "park") {
        // Cross walking paths + central pond/pavilion + lush instanced trees
        addPart(zoneGroup, unitBox, pathMat, 0, 0.09, 0, zw - 0.16, 0.04, 0.34, false);
        addPart(zoneGroup, unitBox, pathMat, 0, 0.09, 0, 0.34, 0.04, zd - 0.16, false);
        if (zone.w >= 2 && zone.h >= 2) {
          addPart(zoneGroup, unitCyl, waterMat, 0, 0.08, 0, Math.min(zw, zd) * 0.34, 0.08, Math.min(zw, zd) * 0.34, false);
        }
        const treeDensity = Math.max(4, Math.min(34, Math.round(zone.w * zone.h * 1.45)));
        for (let t = 0; t < treeDensity; t++) {
          const tx = (rng() - 0.5) * (zw - 0.65);
          const tz = (rng() - 0.5) * (zd - 0.65);
          if (Math.abs(tx) < 0.45 && Math.abs(tz) < 0.45) continue;
          treeTransforms.push({
            x: cx + tx,
            z: cz + tz,
            scale: 0.68 + rng() * 0.48,
            tint: 0.8 + rng() * 0.35,
          });
        }
      } else if (zone.type === "transport") {
        // Road/rail asphalt pad + polygonOffset dashed markings + transit shelter canopy
        const isHorizontal = zw >= zd;
        if (isHorizontal) {
          const dashCount = Math.max(2, Math.floor(zw / 1.4));
          for (let i = 0; i < dashCount; i++) {
            const dx = -zw / 2 + ((i + 0.5) / dashCount) * zw;
            addPart(zoneGroup, unitBox, markingMat, dx, 0.105, 0, 0.68, 0.02, 0.12, false);
          }
          // Elevated light-rail canopy strip
          addPart(bGroup, unitBox, railLightMat, 0, 0.38, -zd * 0.24, zw * 0.45, 0.06, 0.35, false);
          addPart(bGroup, unitBox, podiumMat, -zw * 0.18, 0, -zd * 0.24, 0.14, 0.38, 0.14, false);
          addPart(bGroup, unitBox, podiumMat, zw * 0.18, 0, -zd * 0.24, 0.14, 0.38, 0.14, false);
        } else {
          const dashCount = Math.max(2, Math.floor(zd / 1.4));
          for (let i = 0; i < dashCount; i++) {
            const dz = -zd / 2 + ((i + 0.5) / dashCount) * zd;
            addPart(zoneGroup, unitBox, markingMat, 0, 0.105, dz, 0.12, 0.02, 0.68, false);
          }
          addPart(bGroup, unitBox, railLightMat, -zw * 0.24, 0.38, 0, 0.35, 0.06, zd * 0.45, false);
          addPart(bGroup, unitBox, podiumMat, -zw * 0.24, 0, -zd * 0.18, 0.14, 0.38, 0.14, false);
          addPart(bGroup, unitBox, podiumMat, -zw * 0.24, 0, zd * 0.18, 0.14, 0.38, 0.14, false);
        }
      } else if (zone.type === "water") {
        // Seawall coping rim framing the recessed water basin
        const rimT = 0.24;
        addPart(zoneGroup, unitBox, seawallMat, 0, -0.02, -zd / 2 + rimT / 2, zw, 0.14, rimT, false);
        addPart(zoneGroup, unitBox, seawallMat, 0, -0.02, zd / 2 - rimT / 2, zw, 0.14, rimT, false);
        addPart(zoneGroup, unitBox, seawallMat, -zw / 2 + rimT / 2, -0.02, 0, rimT, 0.14, zd, false);
        addPart(zoneGroup, unitBox, seawallMat, zw / 2 - rimT / 2, -0.02, 0, rimT, 0.14, zd, false);
      }
    }

    // Instanced multi-part trees (trunks + leafy crowns) for fast crisp parks
    if (treeTransforms.length > 0) {
      const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 0.55, 6));
      const crownGeo = trackGeo(new THREE.DodecahedronGeometry(0.42, 0));
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
      const crowns = new THREE.InstancedMesh(crownGeo, foliageMat, treeTransforms.length);
      trunks.castShadow = !isSoftwareGl;
      crowns.castShadow = !isSoftwareGl;
      crowns.receiveShadow = true;

      for (let i = 0; i < treeTransforms.length; i++) {
        const t = treeTransforms[i];
        _dummy.position.set(t.x, 0.1 + 0.275 * t.scale, t.z);
        _dummy.rotation.set(0, t.tint * 3.1, 0);
        _dummy.scale.setScalar(t.scale);
        _dummy.updateMatrix();
        trunks.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, 0.1 + 0.68 * t.scale, t.z);
        _dummy.scale.set(t.scale, t.scale * 1.12, t.scale);
        _dummy.updateMatrix();
        crowns.setMatrixAt(i, _dummy.matrix);

        _tempColor.setRGB(0.22 * t.tint, 0.56 * t.tint, 0.28 * t.tint);
        crowns.setColorAt(i, _tempColor);
      }
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      scene.add(trunks);
      scene.add(crowns);
    }

    // Lighting Mood updater
    const applyMood = (nextMood: LightingMood) => {
      if (nextMood === "day") {
        scene.background = new THREE.Color(0xcfe2f5);
        fog.color.setHex(0xcfe2f5);
        fog.density = 0.0044;
        hemi.color.setHex(0xe8f4ff);
        hemi.groundColor.setHex(0x64748b);
        hemi.intensity = 0.96;
        sun.color.setHex(0xfff5e4);
        sun.intensity = 2.25;
        sun.position.set(36, 56, 30);
        rim.color.setHex(0x8ec5ff);
        rim.intensity = 0.72;
        terrainMat.color.setHex(0x95aa9d);
        cityBaseMat.color.setHex(0xc2cbd6);
        commGlassMat.emissiveIntensity = 0.05;
        resWallMat.emissiveIntensity = 0.04;
        hospWallMat.emissiveIntensity = 0.08;
        railLightMat.emissiveIntensity = 0.25;
        renderer.toneMappingExposure = 1.06;
        scene.environmentIntensity = 0.65;
      } else if (nextMood === "sunset") {
        scene.background = new THREE.Color(0xdba07d);
        fog.color.setHex(0xc98d77);
        fog.density = 0.0056;
        hemi.color.setHex(0xffd2b3);
        hemi.groundColor.setHex(0x3b3556);
        hemi.intensity = 0.85;
        sun.color.setHex(0xff9c5b);
        sun.intensity = 2.6;
        sun.position.set(-48, 22, 26);
        rim.color.setHex(0x7c8cf8);
        rim.intensity = 0.85;
        terrainMat.color.setHex(0x5c6861);
        cityBaseMat.color.setHex(0x7b8391);
        commGlassMat.emissiveIntensity = 0.45;
        resWallMat.emissiveIntensity = 0.42;
        hospWallMat.emissiveIntensity = 0.52;
        railLightMat.emissiveIntensity = 0.8;
        renderer.toneMappingExposure = 1.02;
        scene.environmentIntensity = 0.5;
      } else {
        scene.background = new THREE.Color(0x091428);
        fog.color.setHex(0x091428);
        fog.density = 0.0068;
        hemi.color.setHex(0x35588c);
        hemi.groundColor.setHex(0x0c1322);
        hemi.intensity = 0.68;
        sun.color.setHex(0x7bb4ff);
        sun.intensity = 0.92;
        sun.position.set(28, 48, 24);
        rim.color.setHex(0x38bdf8);
        rim.intensity = 0.7;
        terrainMat.color.setHex(0x162235);
        cityBaseMat.color.setHex(0x1e2c44);
        commGlassMat.emissiveIntensity = 1.15;
        resWallMat.emissiveIntensity = 1.05;
        hospWallMat.emissiveIntensity = 1.1;
        railLightMat.emissiveIntensity = 1.8;
        renderer.toneMappingExposure = 1.05;
        scene.environmentIntensity = 0.35;
      }
      requestRender();
    };

    // Coalesced on-demand render loop + software WebGL frame pacing
    let rafId = 0;
    let disposed = false;
    let transitionActive = false;
    let waitingFence = false;
    let dirty = true;
    let lastTime = performance.now();

    const gl = renderer.getContext() as WebGL2RenderingContext;
    const isWebgl2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let needsMore = false;
      if (transitionActive) {
        const lambda = 7.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, lambda, dt);

        if (
          camera.position.distanceToSquared(_camGoalPos) < 0.04 &&
          controls.target.distanceToSquared(_camGoalTarget) < 0.04
        ) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          transitionActive = false;
        } else {
          needsMore = true;
        }
      }

      if (controls.update() && !isSoftwareGl) {
        needsMore = true;
      }

      if (dirty || needsMore) {
        dirty = false;
        renderer.render(scene, camera);

        if (isSoftwareGl && isWebgl2 && !waitingFence) {
          waitingFence = true;
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed || !sync) {
              waitingFence = false;
              return;
            }
            const status = gl.clientWaitSync(sync, 0, 0);
            if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED || status === gl.WAIT_FAILED) {
              gl.deleteSync(sync);
              waitingFence = false;
              if ((dirty || transitionActive) && !rafId) {
                rafId = requestAnimationFrame(tick);
              }
            } else {
              setTimeout(poll, 8);
            }
          };
          setTimeout(poll, 8);
          return;
        }
      }

      if (needsMore && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    function requestRender() {
      dirty = true;
      if (!rafId && !waitingFence && !disposed) {
        rafId = requestAnimationFrame(tick);
      }
    }

    controls.addEventListener("start", () => {
      transitionActive = false;
    });
    controls.addEventListener("change", () => {
      requestRender();
    });

    // Attach live React-driven updaters
    applyMoodRef.current = applyMood;
    applyHeightRef.current = (s: number) => {
      for (const g of zoneScalableGroups) {
        g.scale.y = s;
      }
      requestRender();
    };
    applyOutlinesRef.current = (show: boolean) => {
      for (const line of outlineLines) {
        line.visible = show;
      }
      requestRender();
    };
    applySelectedRef.current = (id: string | null) => {
      highlightBoxes.forEach((box, key) => {
        box.visible = key === id;
      });
      requestRender();
    };
    applyPresetRef.current = (p: CameraPreset, instant?: boolean) => {
      computeCameraPreset(p, city.gridCols, city.gridRows, _camGoalPos, _camGoalTarget);
      if (instant) {
        transitionActive = false;
        camera.position.copy(_camGoalPos);
        controls.target.copy(_camGoalTarget);
        controls.update();
      } else {
        transitionActive = true;
      }
      requestRender();
    };

    // Click-to-select zone raycasting
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(pickableMeshes, false);
      if (hits.length > 0) {
        const hitZoneId = hits[0].object.userData.zoneId as string | undefined;
        handleSelectZoneRef.current(hitZoneId ?? null);
      } else {
        handleSelectZoneRef.current(null);
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    // Resize observer
    const ro = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const nw = Math.max(1, Math.floor(entry.contentRect.width));
      const nh = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
      requestRender();
    });
    ro.observe(container);

    // Apply initial states & render first frame
    applyMood(mood);
    applyHeightRef.current(heightScale);
    applyOutlinesRef.current(showOutlines);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      envTarget.dispose();
      pmrem.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      renderer.dispose();
      container.innerHTML = "";
    };
    // Rebuild only when the city layout itself changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  useEffect(() => {
    applyMoodRef.current(mood);
  }, [mood]);

  useEffect(() => {
    applyHeightRef.current(heightScale);
  }, [heightScale]);

  useEffect(() => {
    applyOutlinesRef.current(showOutlines);
  }, [showOutlines]);

  useEffect(() => {
    applySelectedRef.current(effectiveSelectedId);
  }, [effectiveSelectedId]);

  const handlePreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    applyPresetRef.current(preset);
  };

  const containerHeight = heightClass ?? (compact ? "h-[360px]" : "h-[540px] lg:h-[600px]");

  return (
    <div
      className={`relative w-full ${containerHeight} rounded-xl border border-slate-800/80 bg-[#081224] overflow-hidden select-none`}
    >
      {/* Isolated WebGL Mount — never place backdrop-blur over this element */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#091222] text-center p-6">
          <Compass className="h-8 w-8 text-slate-500 mb-2" />
          <p className="text-sm font-medium text-white">{webglError}</p>
          <p className="text-xs text-slate-400 mt-1">
            You can continue using the 2D Map Editor to design and view this city.
          </p>
        </div>
      )}

      {/* Subtle Top-Left Interaction Hint (solid navy, no blur) */}
      <div className="absolute top-3 left-3 pointer-events-none flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#081224]/92 px-3 py-1.5 text-[11px] text-slate-200">
        <span className="font-semibold text-white">{city.name}</span>
        <span aria-hidden="true" className="text-slate-500">·</span>
        <span className="text-slate-300 tabular-nums">
          {city.zones.length} zones · {analytics.population.toLocaleString()} pop
        </span>
        {!compact && (
          <>
            <span aria-hidden="true" className="text-slate-500 hidden sm:inline">·</span>
            <span className="text-slate-400 hidden sm:inline">
              Drag to orbit · Scroll to zoom · Click a zone
            </span>
          </>
        )}
      </div>

      {/* Selected Zone Info Card (top-right, appears only when user clicks a building/zone) */}
      {selectedZone && (
        <div className="absolute top-3 right-3 z-20 w-64 max-w-[calc(100%-24px)] rounded-xl border border-sky-500/40 bg-[#081224]/95 p-3.5 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: ZONE_TYPE_META[selectedZone.type].color }}
                />
                <span>{ZONE_TYPE_META[selectedZone.type].shortLabel}</span>
                <span>·</span>
                <span className="capitalize">{selectedZone.density}</span>
              </div>
              <h4 className="text-sm font-semibold text-white truncate mt-0.5">
                {selectedZone.name}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => handleSelectZoneRef.current(null)}
              className="text-slate-400 hover:text-white p-0.5"
              aria-label="Close zone details"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2.5 pt-2.5 border-t border-slate-800 text-[11px]">
            <div>
              <div className="text-slate-400">Size</div>
              <div className="font-mono font-medium text-white tabular-nums">
                {selectedZone.w}×{selectedZone.h} ({selectedZone.w * selectedZone.h} ha)
              </div>
            </div>
            <div>
              <div className="text-slate-400">{getZoneEstimate(selectedZone).label}</div>
              <div className="font-mono font-medium text-sky-300 tabular-nums">
                {getZoneEstimate(selectedZone).value}
              </div>
            </div>
          </div>

          {selectedZone.notes && (
            <p className="text-[11px] text-slate-400 leading-relaxed mt-2 line-clamp-2">
              {selectedZone.notes}
            </p>
          )}

          {onEditIn2D && (
            <button
              type="button"
              onClick={() => onEditIn2D(selectedZone.id)}
              className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors"
            >
              <MapIcon className="h-3.5 w-3.5" />
              Edit in 2D Map
            </button>
          )}
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (NO backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[calc(100%-24px)]">
        <button
          type="button"
          onClick={() => setControlsOpen((o) => !o)}
          className="inline-flex items-center gap-1 rounded-full border border-slate-700/90 bg-[#081224]/95 px-3 py-1 text-[11px] font-medium text-slate-200 hover:text-white hover:border-sky-500/60 transition-colors"
        >
          {controlsOpen ? (
            <>
              <ChevronDown className="h-3 w-3" />
              Hide Controls
            </>
          ) : (
            <>
              <ChevronUp className="h-3 w-3" />
              Show Controls
            </>
          )}
        </button>

        {controlsOpen && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-xl border border-slate-700/80 bg-[#081224]/95 px-3.5 py-2 shadow-xl">
            {/* Camera Angle Buttons */}
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "isometric", label: "3D View" },
                  { id: "top", label: "Top" },
                  { id: "flyover", label: "Street Angle" },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePreset(preset.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activePreset === preset.id
                      ? "bg-blue-600 text-white"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handlePreset("isometric")}
                title="Reset camera angle"
                className="rounded-md p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="hidden sm:block h-4 w-px bg-slate-700" />

            {/* Lighting Mood */}
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "day", label: "Day", Icon: Sun },
                  { id: "sunset", label: "Sunset", Icon: Sunrise },
                  { id: "night", label: "Night", Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMood(id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    mood === id
                      ? "bg-sky-500/25 text-sky-300"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                </button>
              ))}
            </div>

            {!compact && (
              <>
                <div className="hidden sm:block h-4 w-px bg-slate-700" />

                {/* Building Height Slider */}
                <label className="flex items-center gap-2 text-[11px] text-slate-300 whitespace-nowrap">
                  <span>Height</span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.8}
                    step={0.1}
                    value={heightScale}
                    onChange={(e) => setHeightScale(Number(e.target.value))}
                    className="w-16 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-sky-300 w-7">
                    {heightScale.toFixed(1)}×
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowOutlines((s) => !s)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    showOutlines
                      ? "bg-slate-800 text-sky-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Outlines
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
