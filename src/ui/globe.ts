import { moonTexturePath, terraformingStage, texturePathForBody } from "../outerMoons.js";
/**
 * 0.13.0 — 3D Moon / Mars globes as the live solar-side view.
 * Rendering approach + HUD glyphs reused from the Sep 1 Moon Globe (fully lit
 * MeshBasicMaterial mosaic, canvas-drawn HUD decals on the sphere).
 * Read-only: receives plain marker data from the UI; never touches sim state.
 * Loaded lazily (dynamic import) so three.js + textures only load when playing.
 */
import { svgDataUrl } from "./svgUrl.js";
import { limbVisibility } from "./limb.js";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { clampLevel, drawHudIcon, worldPlaneSize } from "./hudIcon.js";
import { drawAlertRing, drawPinHead, stemHeight } from "./pinIcon.js";
import type { Body, NodeType } from "../types.js";
import moonUrl from "./textures/moon.jpg?url";
import marsUrl from "./textures/mars.jpg?url";
import ceresUrl from "./textures/ceres.jpg?url";
import vestaUrl from "./textures/vesta.jpg?url";
import { BELT_RING_RADIUS, BELT_ROCKS, type BeltRockDef } from "./beltRocks.js";

export type GlobeBody = Body;
export type MarkerStyle = "pin" | "glyph";
export interface GlobeMarker {
  useNationColorForIndep?: boolean;
  horde?: "stirring" | "major";
  id: string; lat: number; lon: number; level: number; color: string;
  /** Plain-text tooltip lines (first = title). */
  info: string[];
  /** 0.13.1 pin fields. */
  independent: boolean; fervor: number | null; specialty: NodeType;
  alert: boolean; war: boolean; fresh: boolean;
  /** 0.17.0 Oxygen crisis badge. */
  o2Crisis?: boolean;
  /** 0.19.0 nomad camp / hoarder badges. */
  camp?: boolean; hoarder?: boolean;
  /** 0.15.2 the colony's own flag (small-mode SVG), shown on the pin as its primary identity. */
  flagSvg?: string;
  /** 0.20.0 belt view: which asteroid the colony sits on. */
  rock?: string;
}

const RADIUS = 1;
const DECAL_OFFSET = 0.006;
const HUD_CANVAS = 128;
/** Game view is smaller on screen than the Sep 1 globe; enlarge glyphs a bit. */
const MARKER_SCALE = 1.5;
const OUT = new THREE.Vector3(0, 0, 1);
function publicTextureUrl(rel: string): string {
  const base = typeof window !== "undefined" && window.location.pathname.includes("/versions/") ? "../../" : "./";
  return base + rel;
}
const TEXTURES: Partial<Record<GlobeBody, string>> = {
  Moon: publicTextureUrl("textures/moon.jpg"),
  Mars: publicTextureUrl("textures/mars.jpg"),
  Venus: publicTextureUrl("textures/venus.jpg"),
  Mercury: publicTextureUrl("textures/mercury.jpg"),
  Jupiter: publicTextureUrl("textures/jupiter.jpg"),
  Saturn: publicTextureUrl("textures/saturn.jpg"),
};
const BASE_COLORS: Record<GlobeBody, number> = {
  Moon: 0x8a8a8a, Mars: 0x8a4a32, Belt: 0x6f6a62,
  Venus: 0xd4a44a, Mercury: 0x7b7874, Jupiter: 0xc89a6a, Saturn: 0xdcc58d,
};
/** 0.27.0: Crisp deterministic procedural equirectangular textures for Venus, Mercury, Jupiter, Saturn. */
function makeProceduralPlanetTexture(body: GlobeBody): THREE.CanvasTexture {
  const W = 512, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  const rnd = lcg(body === "Venus" ? 101 : body === "Mercury" ? 202 : body === "Jupiter" ? 303 : 404);
  if (body === "Venus") {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#b8822e"); g.addColorStop(0.25, "#dfa94c"); g.addColorStop(0.5, "#eccb7f");
    g.addColorStop(0.75, "#d89f44"); g.addColorStop(1, "#a97428");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 42; i++) {
      const y = rnd() * H, h = 4 + rnd() * 16;
      ctx.fillStyle = i % 2 ? "rgba(255,238,185,0.22)" : "rgba(155,96,24,0.18)";
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= W; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.025 + i) * 7);
      ctx.lineTo(W, y + h); ctx.lineTo(0, y + h); ctx.closePath(); ctx.fill();
    }
  } else if (body === "Mercury") {
    ctx.fillStyle = "#797671"; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) {
      const x = rnd() * W, y = rnd() * H, r = 2 + rnd() * 16;
      ctx.fillStyle = rnd() < 0.5 ? "rgba(52,50,47,0.45)" : "rgba(158,154,146,0.32)";
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(195,190,180,0.35)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (body === "Jupiter") {
    const bands = ["#7d5942", "#c8a882", "#e3d4be", "#b97a4f", "#dfc7a4", "#9f5a38", "#e8dac6", "#c49468", "#8f593b", "#d8c3a5", "#76543e"];
    bands.forEach((col, i) => {
      const y0 = (i / bands.length) * H, bh = H / bands.length + 2;
      ctx.fillStyle = col; ctx.fillRect(0, y0, W, bh);
    });
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 2 ? "rgba(255,244,226,0.16)" : "rgba(120,58,32,0.16)";
      ctx.fillRect(0, rnd() * H, W, 2 + rnd() * 6);
    }
    // Great Red Spot
    ctx.fillStyle = "rgba(182,78,48,0.85)";
    ctx.beginPath(); ctx.ellipse(W * 0.62, H * 0.64, 28, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(240,210,175,0.6)"; ctx.lineWidth = 2; ctx.stroke();
  } else {
    // Saturn: pale champagne-gold subtle bands
    const bands = ["#9f8e64", "#cbb57f", "#e6d4a2", "#d8c188", "#efe2b9", "#d5bd82", "#c2aa72", "#a59264"];
    bands.forEach((col, i) => {
      ctx.fillStyle = col; ctx.fillRect(0, (i / bands.length) * H, W, H / bands.length + 2);
    });
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 ? "rgba(255,249,224,0.14)" : "rgba(140,118,74,0.12)";
      ctx.fillRect(0, rnd() * H, W, 2 + rnd() * 5);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const ROCK_TEXTURES: Record<string, string> = { Ceres: ceresUrl, Vesta: vestaUrl };
/** 0.20.0 belt: pins lift less above a small rock (world units per unit stem height). */
const BELT_STEM = 0.55;

/** Own tiny LCG (cosmetic only). */
function lcg(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
interface Rock { def: BeltRockDef; center: THREE.Vector3; r: number; mesh: THREE.Mesh }

/** Equirectangular maps centered on 0° lon; SphereGeometry puts texture center at +X. */
function latLonToVector3(lat: number, lon: number, r: number, t = new THREE.Vector3()): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(lon + 180);
  const theta = THREE.MathUtils.degToRad(90 - lat);
  const s = Math.sin(theta);
  return t.set(-Math.cos(phi) * s * r, Math.cos(theta) * r, Math.sin(phi) * s * r);
}

export interface GlobeRoute {
  id: string; kind: "regional" | "outer"; color: string;
  /** regional: a = source, b = destination. outer: a = this colony's site. */
  a: { lat: number; lon: number; rock?: string }; b?: { lat: number; lon: number; rock?: string };
  twoWay: boolean;
  /** outer only */
  inbound?: boolean; otherBody?: string; flagSvg?: string; label?: string; fanIndex?: number;
  /** 0.20.0 grouped outer routes (same colony, same partner body, same direction): count + every label for the tooltip. */
  count?: number; labels?: string[];
}

interface Pin {
  m: GlobeMarker; root: THREE.Group; pickables: THREE.Object3D[]; key: string;
  textures: THREE.Texture[]; materials: THREE.Material[]; geos: THREE.BufferGeometry[];
  alert?: THREE.Sprite;
  /** Screen-space anchor used for route-label declutter. */
  head?: THREE.Object3D;
  /** 0.15.3 billboards drawn without depth test; hidden/faded by an explicit globe-occlusion test. */
  sprites?: THREE.Sprite[];
  /** Point whose visibility decides the sprites (pin tip / lifted glyph site). */
  anchor?: THREE.Vector3;
  /** 0.20.0 occluding body for the limb test (globe: origin / RADIUS; belt: the pin's rock). */
  occ?: { c: THREE.Vector3; r: number };
}

/** 0.15.2 flag sizes (sizeAttenuation=false units): the colony's own flag is clearly larger than trade-partner flags. */
const PIN_FLAG_W = 0.046;
const ROUTE_FLAG_W = 0.026;
const PIN_HEAD_PX = 128;
const PIN_SCALE = 0.095;

const views = new Set<GlobeView>();
let raf = 0;
function loop(): void {
  raf = requestAnimationFrame(loop);
  for (const v of views) v.frame();
}

export class GlobeView {
  readonly el: HTMLElement;
  private canvas = document.createElement("canvas");
  private tip = document.createElement("div");
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 400);
  private controls: OrbitControls;
  private group = new THREE.Group();
  private sphere: THREE.Mesh;
  private pins = new Map<string, Pin>();
  private geo = new THREE.PlaneGeometry(1, 1);
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private selectedId: string | null = null;
  private hoverId: string | null = null;
  private down = { x: 0, y: 0 };
  private textureRequested = false;
  private tfStage: 0 | 1 | 2 | 3 = 0;
  private tfTexCache = new Map<number, THREE.Texture>();
  private moonTexCache = new Map<string, THREE.Texture>();
  private focusedMoon: string | null = null;
  private ringMesh: THREE.Mesh | null = null;
  /** Until the player drags/zooms, keep the camera aimed at the colonies. */
  private userMoved = false;

  constructor(el: HTMLElement, readonly body: GlobeBody, private onSelect: (id: string) => void) {
    this.el = el;
    el.classList.add("globe-view");
    el.dataset.body = body;
    el.dataset.markers = "0";
    this.canvas.className = "globe-canvas";
    this.tip.className = "globe-tip";
    this.tip.hidden = true;
    const label = document.createElement("div");
    label.className = "globe-label";
    label.textContent = body.toUpperCase();
    el.append(this.canvas, label, this.tip);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x05070d, 1);

    this.camera.position.copy(body === "Moon" ? new THREE.Vector3(0, -1.35, 2.55) : body === "Belt" ? new THREE.Vector3(0, 4.6, 9.2) : new THREE.Vector3(0, 0.25, 2.9));
    this.controls = new OrbitControls(this.camera, this.canvas);
    Object.assign(this.controls, {
      enablePan: false, enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.55, zoomSpeed: 0.85,
      minDistance: 1.25, maxDistance: 6, minPolarAngle: 0.04, maxPolarAngle: Math.PI - 0.04,
    });
    if (body === "Belt") Object.assign(this.controls, { minDistance: 0.8, maxDistance: 18 });

    // Near side (0° lon) faces the camera.
    if (body !== "Belt") this.group.rotation.y = -Math.PI / 2;
    this.scene.add(this.group, makeStars(1600));
    this.sphere = new THREE.Mesh(
      new THREE.SphereGeometry(body === "Belt" ? 0.001 : RADIUS, body === "Belt" ? 4 : 96, body === "Belt" ? 4 : 64),
      new THREE.MeshBasicMaterial({ color: BASE_COLORS[body] ?? 0x8a8a8a }),
    );
    if (body === "Belt") {
      this.sphere.visible = false; this.buildBelt();
    } else {
      this.group.add(this.sphere);
      if (body === "Saturn") {
        const ringGeo = new THREE.RingGeometry(1.32, 2.05, 72);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xdcc796, side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthWrite: false });
        const ring = new THREE.Mesh(ringGeo, ringMat);
      this.ringMesh = ring;
        ring.rotation.x = Math.PI / 2 - 0.32;
        this.group.add(ring);
      }
    }

    this.controls.addEventListener("start", () => { this.userMoved = true; });
    this.canvas.addEventListener("pointerdown", (e) => { this.down = { x: e.clientX, y: e.clientY }; });
    this.canvas.addEventListener("pointerup", (e) => {
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) return;
      const id = this.pick(e);
      if (id && !id.startsWith("route:")) this.onSelect(id);
    });
    this.canvas.addEventListener("pointermove", (e) => this.hover(e));
    this.canvas.addEventListener("pointerleave", () => { this.hoverId = null; this.tip.hidden = true; this.canvas.style.cursor = ""; });

    views.add(this);
    if (!raf) raf = requestAnimationFrame(loop);
  }

  /** Lazy texture load: only once the view is first shown. */
  private ensureTexture(): void {
    if (this.textureRequested) return;
    this.textureRequested = true;
    if (this.body === "Belt") {
      // 0.20.0: Ceres + Vesta Dawn maps, loaded only when the belt view is first shown
      let left = 0, failed = false;
      for (const rk of this.rocks) {
        const url = ROCK_TEXTURES[rk.def.name];
        if (!url) continue;
        left++;
        new THREE.TextureLoader().load(url, (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          const mat = rk.mesh.material as THREE.MeshStandardMaterial;
          mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
          if (--left === 0 && !failed) this.el.dataset.texture = "loaded";
        }, undefined, () => { failed = true; this.el.dataset.texture = "failed"; });
      }
      return;
    }
    const texUrl = TEXTURES[this.body];
    if (!texUrl) {
      const t = makeProceduralPlanetTexture(this.body);
      const mat = this.sphere.material as THREE.MeshBasicMaterial;
      mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
      this.el.dataset.texture = "loaded";
      return;
    }
    const stageRel = texturePathForBody(this.body, this.tfStage);
    const activeUrl = stageRel ? publicTextureUrl(stageRel) : texUrl;
    this.el.dataset.tfStage = String(this.tfStage);
    new THREE.TextureLoader().load(activeUrl, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      this.tfTexCache.set(this.tfStage, t);
      const mat = this.sphere.material as THREE.MeshBasicMaterial;
      mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
      this.el.dataset.texture = "loaded";
    }, undefined, () => { const t = makeProceduralPlanetTexture(this.body); const mat = this.sphere.material as THREE.MeshBasicMaterial; mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; this.el.dataset.texture = "fallback"; });
  }

  // --- 0.20.0 asteroid belt (ring of named rocks; Ceres + Vesta textured, the rest procedural) ---
  private rocks: Rock[] = [];
  private rockByName = new Map<string, Rock>();
  private buildBelt(): void {
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.35));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(6, 3, 4);
    this.scene.add(sun);
    // dust ring
    const rnd = lcg(4242), n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, rr = BELT_RING_RADIUS - 0.55 + rnd() * 1.1, yy = (rnd() - 0.5) * 0.22;
      pos.set([Math.cos(a) * rr, yy, Math.sin(a) * rr], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.group.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.018, color: 0x9a8f80, transparent: true, opacity: 0.55, depthWrite: false })));
    BELT_ROCKS.forEach((def, i) => {
      const a = THREE.MathUtils.degToRad(def.angle);
      const center = new THREE.Vector3(Math.cos(a) * BELT_RING_RADIUS, def.y, Math.sin(a) * BELT_RING_RADIUS);
      let geo: THREE.BufferGeometry;
      if (def.textured) geo = new THREE.SphereGeometry(1, 48, 32);
      else {
        // procedural rock: displaced icosphere (deterministic per rock)
        const ico = new THREE.IcosahedronGeometry(1, 3);
        const p = ico.getAttribute("position") as THREE.BufferAttribute;
        const r2 = lcg(1000 + i * 77);
        const bumps = Array.from({ length: 9 }, () => ({ d: new THREE.Vector3(r2() - 0.5, r2() - 0.5, r2() - 0.5).normalize(), k: 0.06 + r2() * 0.14 }));
        const v = new THREE.Vector3();
        // displace by direction (shared vertices of the non-indexed geometry move together)
        for (let j = 0; j < p.count; j++) {
          v.fromBufferAttribute(p, j).normalize();
          let s = 1;
          for (const b of bumps) s -= b.k * Math.max(0, v.dot(b.d) - 0.55) * 2.2;
          s += 0.03 * Math.sin(v.x * 9 + i) * Math.cos(v.y * 7 - i);
          p.setXYZ(j, v.x * s, v.y * s, v.z * s);
        }
        ico.computeVertexNormals();
        geo = ico;
      }
      const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(def.color), roughness: 1, metalness: 0, flatShading: !def.textured });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(center);
      mesh.scale.set(def.r * def.shape[0], def.r * def.shape[1], def.r * def.shape[2]);
      mesh.userData.rock = def.name;
      this.group.add(mesh);
      const rock: Rock = { def, center, r: def.r * Math.min(...def.shape) * 0.95, mesh };
      this.rocks.push(rock); this.rockByName.set(def.name, rock);
      // name label
      const tex = this.canvasTex(128, (ctx) => {
        ctx.font = "600 22px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(5,7,13,0.55)"; ctx.fillRect(4, 46, 120, 36);
        ctx.fillStyle = "#d6c7a1"; ctx.fillText(def.name, 64, 64);
      });
      const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthWrite: false, depthTest: false, transparent: true, opacity: 0.85 }));
      lab.position.copy(center.clone().add(new THREE.Vector3(0, -(def.r * def.shape[1] + 0.09), 0)));
      lab.scale.set(0.085, 0.085, 1);
      lab.renderOrder = 1;
      this.group.add(lab);
    });
    this.el.dataset.rocks = String(this.rocks.length);
  }
  private occluders(): THREE.Object3D[] { return this.body === "Belt" ? this.rocks.map((r) => r.mesh) : [this.sphere]; }
  /** Surface point + outward normal for a site (globe: unit sphere; belt: ray-cast onto the named rock). */
  private surface(lat: number, lon: number, rockName?: string): { p: THREE.Vector3; n: THREE.Vector3; occ: { c: THREE.Vector3; r: number }; k: number } {
    const n = latLonToVector3(lat, lon, 1).normalize();
    if (this.body !== "Belt") return { p: n.clone().multiplyScalar(RADIUS), n, occ: { c: new THREE.Vector3(), r: RADIUS }, k: 1 };
    const rock = this.rockByName.get(rockName ?? "") ?? this.rocks[0]!;
    rock.mesh.updateMatrixWorld();
    const from = rock.center.clone().add(n.clone().multiplyScalar(rock.def.r * 4));
    this.ray.set(from, n.clone().negate());
    const hit = this.ray.intersectObject(rock.mesh, false)[0];
    const p = hit ? hit.point.clone() : rock.center.clone().add(n.clone().multiplyScalar(rock.def.r));
    return { p, n, occ: { c: rock.center.clone(), r: rock.r }, k: BELT_STEM };
  }

  private routeRoot = new THREE.Group();
  private routeKey = "";
  private routeDisposables: { dispose(): void }[] = [];
  private routeLabels: THREE.Sprite[] = [];
  private routeTips = new Map<string, { lines: string[]; color: string }>();

  /**
   * 0.15.2 flag → canvas texture (96×64 flag, optional coloured frame). Loads async; onDone reports
   * success and how many opaque pixels the flag area got (smoke checks the flags really render).
   */
  private flagTexture(svg: string | undefined, frame: string | null, onDone?: (ok: boolean, inked: number) => void): { tex: THREE.CanvasTexture } {
    const pad = frame ? 8 : 0, fw = 96, fh = 64;
    const canvas = document.createElement("canvas");
    canvas.width = fw + pad * 2; canvas.height = fh + pad * 2;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const drawFrame = () => {
      if (!frame) return;
      ctx.fillStyle = frame;
      ctx.beginPath(); ctx.roundRect(0, 0, canvas.width, canvas.height, 8); ctx.fill();
    };
    drawFrame();
    tex.needsUpdate = true;
    if (!svg) return { tex };
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawFrame();
      ctx.drawImage(img, pad, pad, fw, fh);
      let inked = 0;
      try {
        const d = ctx.getImageData(pad, pad, fw, fh).data;
        for (let i = 3; i < d.length; i += 4 * 7) if (d[i]! > 200) inked++;
      } catch { inked = 1; }
      tex.needsUpdate = true;
      onDone?.(true, inked);
    };
    img.onerror = () => onDone?.(false, 0);
    img.src = svgDataUrl(svg);
    return { tex };
  }

  /** Colony's own flag sprite (pins: hangs from the stem just under the fervor ring; glyphs: beside the glyph). */
  private pinFlag(pin: Pin, m: GlobeMarker, at: THREE.Vector3, w: number, centre: [number, number]): void {
    if (!m.flagSvg) return;
    const { tex } = this.flagTexture(m.flagSvg, null, (ok) => {
      const k = ok ? "pinFlagsLoaded" : "pinFlagsFailed";
      this.el.dataset[k] = String(Number(this.el.dataset[k] || 0) + 1);
    });
    const mat = new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthWrite: false, depthTest: false, transparent: true });
    const fl = new THREE.Sprite(mat);
    (pin.sprites ??= []).push(fl);
    fl.position.copy(at);
    fl.scale.set(w, (w * 2) / 3, 1);
    fl.center.set(centre[0], centre[1]);
    fl.renderOrder = 4;
    pin.root.add(fl);
    pin.pickables.push(fl);
    pin.textures.push(tex); pin.materials.push(mat);
  }

  /** 0.14.1 trade routes: regional arcs across the surface, outer lines into space with a flag label. */
  setRoutes(routes: GlobeRoute[], visible: boolean): void {
    this.routeRoot.visible = visible;
    if (!this.routeRoot.parent) this.group.add(this.routeRoot);
    const key = JSON.stringify(routes);
    if (key === this.routeKey) return;
    this.routeKey = key;
    this.routeDisposables.forEach((d) => d.dispose());
    this.routeDisposables = [];
    this.routeRoot.clear();
    const coneGeo = new THREE.ConeGeometry(0.013, 0.038, 10);
    this.routeDisposables.push(coneGeo);
    const UP = new THREE.Vector3(0, 1, 0);
    const cone = (mat: THREE.Material, at: THREE.Vector3, dir: THREE.Vector3) => {
      const c = new THREE.Mesh(coneGeo, mat);
      c.position.copy(at);
      c.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
      this.routeRoot.add(c);
    };
    let flagTotal = 0, flagLoaded = 0, flagFailed = 0, minInk = Infinity;
    this.el.dataset.routeFlagsLoaded = "0"; this.el.dataset.routeFlagsFailed = "0";
    this.routeLabels = [];
    this.routeTips.clear();
    for (const r of routes) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(r.color) });
      this.routeDisposables.push(mat);
      if (r.kind === "regional" && r.b && this.body !== "Belt") {
        const va = latLonToVector3(r.a.lat, r.a.lon, 1).normalize();
        const vb = latLonToVector3(r.b.lat, r.b.lon, 1).normalize();
        const ang = va.angleTo(vb);
        const lift = 0.03 + 0.14 * (ang / Math.PI);
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 32; i++) {
          const t = i / 32;
          // 0.15.3 great-circle slerp (lerp+normalize collapsed through the body for near-antipodal pairs)
          const sa = Math.sin(ang) || 1;
          const v = ang < 1e-4 ? va.clone()
            : va.clone().multiplyScalar(Math.sin((1 - t) * ang) / sa).add(vb.clone().multiplyScalar(Math.sin(t * ang) / sa));
          if (v.lengthSq() < 1e-6) v.copy(va);
          v.normalize().multiplyScalar(RADIUS + DECAL_OFFSET + lift * Math.sin(Math.PI * t));
          pts.push(v);
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, 48, 0.0035, 6, false);
        this.routeDisposables.push(geo);
        this.routeRoot.add(new THREE.Mesh(geo, mat));
        cone(mat, curve.getPointAt(0.88), curve.getTangentAt(0.88));
        if (r.twoWay) cone(mat, curve.getPointAt(0.12), curve.getTangentAt(0.12).negate());
      } else {
        const sf = this.surface(r.a.lat, r.a.lon, r.a.rock);
        const n = sf.n;
        let t1 = new THREE.Vector3().crossVectors(n, UP);
        if (t1.lengthSq() < 1e-4) t1 = new THREE.Vector3(1, 0, 0);
        t1.normalize().applyAxisAngle(n, (r.fanIndex || 0) * 1.25);
        const dir = n.clone().add(t1.multiplyScalar(0.45)).normalize();
        const start = sf.p.clone().add(n.clone().multiplyScalar(DECAL_OFFSET));
        const end = start.clone().add(dir.clone().multiplyScalar(this.body === "Belt" ? 0.3 : 0.42));
        const geo = new THREE.TubeGeometry(new THREE.LineCurve3(start, end), 4, 0.0035, 6, false);
        this.routeDisposables.push(geo);
        this.routeRoot.add(new THREE.Mesh(geo, mat));
        if (r.inbound || r.twoWay) cone(mat, start.clone().add(dir.clone().multiplyScalar(0.06)), dir.clone().negate());
        if (!r.inbound || r.twoWay) cone(mat, end.clone(), dir);
        // 0.15.2: small partner flag framed in the route colour at the far end; text on hover.
        // 0.20.0 grouped routes: one label per (colony, partner body, direction) with a ×N count
        const tip = (r.count ?? 1) > 1
          ? [`${r.inbound ? "←" : "→"} ${r.otherBody ?? ""} ×${r.count}`, ...(r.labels ?? [r.label ?? ""])]
          : [`${r.inbound ? "←" : "→"} ${r.otherBody ?? ""}`, r.label ?? ""];
        const { tex } = this.flagTexture(r.flagSvg, r.color, (ok, inked) => {
          if (ok) { flagLoaded++; minInk = Math.min(minInk, inked); } else flagFailed++;
          this.el.dataset.routeFlagsLoaded = String(flagLoaded);
          this.el.dataset.routeFlagsFailed = String(flagFailed);
          this.el.dataset.routeFlagMinInk = String(minInk === Infinity ? 0 : minInk);
        });
        if (r.flagSvg) flagTotal++;
        const smat = new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthWrite: false, depthTest: false, transparent: true });
        const sprite = new THREE.Sprite(smat);
        sprite.position.copy(end.clone().add(dir.clone().multiplyScalar(0.03)));
        sprite.scale.set(ROUTE_FLAG_W * 1.17, ROUTE_FLAG_W * 0.83, 1);
        sprite.renderOrder = 3; // below pin heads/flags (4)
        sprite.userData.routeId = `route:${r.id}`;
        sprite.userData.occ = sf.occ;
        if ((r.count ?? 1) > 1) {
          // count badge beside the partner flag
          const btex = this.canvasTex(64, (ctx) => {
            ctx.fillStyle = "rgba(5,7,13,0.85)"; ctx.beginPath(); ctx.arc(32, 32, 26, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = r.color; ctx.lineWidth = 4; ctx.stroke();
            ctx.fillStyle = "#fff"; ctx.font = "bold 34px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(`${r.count}`, 32, 34);
          });
          const bmat = new THREE.SpriteMaterial({ map: btex, sizeAttenuation: false, depthWrite: false, depthTest: false, transparent: true });
          const badge = new THREE.Sprite(bmat);
          badge.position.copy(sprite.position);
          badge.center.set(-0.25, -0.15);
          badge.scale.set(ROUTE_FLAG_W * 0.85, ROUTE_FLAG_W * 0.85, 1);
          badge.renderOrder = 3;
          sprite.userData.badge = badge;
          this.routeRoot.add(badge);
          this.routeDisposables.push(btex, bmat);
        }
        this.routeTips.set(`route:${r.id}`, { lines: tip, color: r.color });
        this.routeLabels.push(sprite);
        this.routeRoot.add(sprite);
        this.routeDisposables.push(tex, smat);
      }
    }
    this.el.dataset.routes = String(routes.length);
    this.el.dataset.groupedRoutes = String(routes.filter((r) => (r.count ?? 1) > 1).length);
    this.el.dataset.routeFlags = String(flagTotal);
  }

  private style: MarkerStyle = "pin";
  setStyle(style: MarkerStyle): void {
    if (style === this.style) return;
    this.style = style;
    for (const [id, p] of [...this.pins]) this.dispose(p, id);
    this.update(this.lastMarkers, this.selectedId);
  }
  private lastMarkers: GlobeMarker[] = [];

  /** 0.32.0: Live-switch progressive terraforming texture (stages 0..3) on Mars, Venus, Mercury. */
  setTerraforming(tfLevel: number, enabled: boolean): void {
    const next = terraformingStage(this.body, tfLevel, enabled);
    this.el.dataset.tfStage = String(next);
    if (next === this.tfStage || this.body === "Belt") return;
    this.tfStage = next;
    if (!this.textureRequested) return;
    const cached = this.tfTexCache.get(next);
    if (cached) {
      const mat = this.sphere.material as THREE.MeshBasicMaterial;
      mat.map = cached; mat.color.set(0xffffff); mat.needsUpdate = true;
      return;
    }
    const rel = texturePathForBody(this.body, next);
    if (!rel) return;
    new THREE.TextureLoader().load(publicTextureUrl(rel), (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      this.tfTexCache.set(next, t);
      if (this.tfStage === next) {
        const mat = this.sphere.material as THREE.MeshBasicMaterial;
        mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
      }
    });
  }

    /** 0.34.0: Swap Jupiter/Saturn 3D globe directly to an individual NASA-textured moon (or null for Gas Giant overview). */
  setFocusedMoon(moon: string | null): void {
    if (this.body !== "Jupiter" && this.body !== "Saturn") return;
    if (moon === this.focusedMoon) return;
    this.focusedMoon = moon;
    if (moon) this.el.dataset.focusedMoon = moon;
    else delete this.el.dataset.focusedMoon;
    if (this.ringMesh) this.ringMesh.visible = !moon;
    if (!this.textureRequested) return;
    const mat = this.sphere.material as THREE.MeshBasicMaterial;
    if (!moon) {
      const baseTex = this.tfTexCache.get(0);
      if (baseTex) { mat.map = baseTex; mat.color.set(0xffffff); mat.needsUpdate = true; }
      return;
    }
    const cached = this.moonTexCache.get(moon);
    if (cached) { mat.map = cached; mat.color.set(0xffffff); mat.needsUpdate = true; return; }
    const url = publicTextureUrl(moonTexturePath(moon));
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      this.moonTexCache.set(moon, t);
      if (this.focusedMoon === moon) {
        mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
      }
    }, undefined, () => {
      const t = makeProceduralPlanetTexture(this.body);
      if (this.focusedMoon === moon) {
        mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
      }
    });
  }

    update(markers: GlobeMarker[], selectedId: string | null): void {
    this.lastMarkers = markers;
    this.selectedId = selectedId;
    const live = new Set(markers.map((m) => m.id));
    for (const [id, p] of [...this.pins]) if (!live.has(id)) this.dispose(p, id);
    for (const m of markers) {
      const sel = m.id === selectedId;
      const key = [this.style, clampLevel(m.level), m.color, sel, m.independent, m.fervor === null ? "-" : Math.round(m.fervor * 20),
        m.specialty, m.alert, m.war, m.fresh, m.o2Crisis ? 1 : 0, m.camp ? 1 : 0, m.hoarder ? 1 : 0, m.lat.toFixed(3), m.lon.toFixed(3), m.flagSvg ?? ""].join("|");
      const old = this.pins.get(m.id);
      if (old && old.key === key) { old.m = m; continue; }
      if (old) this.dispose(old, m.id);
      const p = this.style === "pin" ? this.buildPin(m, sel) : this.buildGlyph(m, sel);
      p.key = key;
      for (const o of p.pickables) o.userData.id = m.id;
      this.group.add(p.root);
      this.pins.set(m.id, p);
    }
    this.el.dataset.markers = String(this.pins.size);
    if (!this.userMoved && this.pins.size && this.body !== "Belt") this.aimAtColonies();
  }

  /** Face the hemisphere that shows the most colonies (direction among marker sites). */
  private aimAtColonies(): void {
    this.group.updateMatrixWorld();
    const dirs = [...this.pins.values()].map((p) => p.pickables[0]!.getWorldPosition(new THREE.Vector3()).normalize());
    let best = dirs[0]!, bestScore = -1;
    for (const d of dirs) {
      const near = dirs.filter((o) => o.dot(d) > 0.55);
      const c = near.reduce((a, o) => a.add(o), new THREE.Vector3()).normalize();
      const score = dirs.reduce((a, o) => a + Math.max(0, o.dot(c) - 0.3), 0);
      if (score > bestScore) { bestScore = score; best = c; }
    }
    // Slight tilt toward the equator so polar sites are not edge-on.
    const flat = new THREE.Vector3(best.x, 0, best.z);
    const dir = flat.lengthSq() > 1e-4 ? best.clone().lerp(flat.normalize(), 0.25).normalize() : best.clone();
    this.camera.position.copy(dir.multiplyScalar(this.camera.position.length()));
    this.controls.update();
  }

  private canvasTex(size: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildGlyph(m: GlobeMarker, sel: boolean): Pin {
    const tex = this.canvasTex(HUD_CANVAS, (ctx) => drawHudIcon(ctx, HUD_CANVAS, m.level, m.color, { selected: sel, fit: true }));
    tex.premultiplyAlpha = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, premultipliedAlpha: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.renderOrder = 2;
    const sf = this.surface(m.lat, m.lon, m.rock);
    const pos = sf.p.clone().add(sf.n.clone().multiplyScalar(DECAL_OFFSET));
    mesh.position.copy(pos);
    mesh.quaternion.setFromUnitVectors(OUT, sf.n);
    const s = worldPlaneSize(m.level) * MARKER_SCALE * (sel ? 1.15 : 1) * (this.body === "Belt" ? 0.7 : 1);
    mesh.scale.set(s, s, 1);
    const root = new THREE.Group();
    root.add(mesh);
    const pin: Pin = { m, root, pickables: [mesh], key: "", textures: [tex], materials: [mat], geos: [], head: mesh, sprites: [], anchor: pos.clone().add(sf.n.clone().multiplyScalar(0.01)), occ: sf.occ };
    // 0.15.2 own flag beside the glyph (to the right); anchored just above the surface
    this.pinFlag(pin, m, pos.clone().add(sf.n.clone().multiplyScalar(0.01)), PIN_FLAG_W * 0.8 * (sel ? 1.15 : 1), [-0.35, 0.5]);
    return pin;
  }

  private buildPin(m: GlobeMarker, sel: boolean): Pin {
    const root = new THREE.Group();
    const sf = this.surface(m.lat, m.lon, m.rock);
    const base = sf.p, n = sf.n;
    const h = stemHeight(m.level) * sf.k;
    const tip = base.clone().add(n.clone().multiplyScalar(h));
    // Stem: thin cylinder (WebGL lines are 1px), with a dark sleeve for contrast on the bright Moon
    const stemGeo = new THREE.CylinderGeometry(0.0032, 0.0032, h, 6, 1, true);
    const sleeveGeo = new THREE.CylinderGeometry(0.0055, 0.0055, h, 6, 1, true);
    const stemMat = new THREE.MeshBasicMaterial({ color: m.independent ? 0xffffff : new THREE.Color(m.color) });
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x05070d, transparent: true, opacity: 0.55, depthWrite: false });
    const stem = new THREE.Mesh(stemGeo, stemMat);
    const shadow = new THREE.Mesh(sleeveGeo, shadowMat);
    for (const o of [stem, shadow]) {
      o.position.copy(base.clone().add(n.clone().multiplyScalar(h / 2)));
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    }
    shadow.renderOrder = 1; stem.renderOrder = 2;
    const footGeo = new THREE.CircleGeometry(0.008, 12);
    const footMat = new THREE.MeshBasicMaterial({ color: 0x05070d, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.copy(base.clone().add(n.clone().multiplyScalar(DECAL_OFFSET)));
    foot.quaternion.setFromUnitVectors(OUT, n);
    const tex = this.canvasTex(PIN_HEAD_PX, (ctx) => drawPinHead(ctx, PIN_HEAD_PX, {
      level: m.level, color: m.color, independent: m.independent, fervor: m.fervor,
      specialty: m.specialty, selected: sel, war: m.war, fresh: m.fresh, o2Crisis: m.o2Crisis, camp: m.camp, hoarder: m.hoarder, useNationColorForIndep: m.useNationColorForIndep, horde: m.horde,
    }));
    const headMat = new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthWrite: false, depthTest: false, transparent: true });
    const head = new THREE.Sprite(headMat);
    head.position.copy(tip);
    const sc = PIN_SCALE * (sel ? 1.2 : 1);
    head.scale.set(sc, sc, 1);
    head.renderOrder = 4;
    root.add(shadow, stem, foot, head);
    const pin: Pin = { m, root, pickables: [head], key: "", textures: [tex], materials: [stemMat, shadowMat, footMat, headMat], geos: [stemGeo, sleeveGeo, footGeo], head, sprites: [head], anchor: tip.clone(), occ: sf.occ };
    // 0.15.2 own flag: a pennant flying right from the stem just below the fervor ring (badge is top-right,
    // swords bottom-left, so the lower-right is free). Top-left corner sits 0.40·head below / 0.06·head right of the tip.
    const fw = PIN_FLAG_W * (sel ? 1.2 : 1), fh = (fw * 2) / 3;
    this.pinFlag(pin, m, tip, fw, [-(sc * 0.06) / fw, 1 + (sc * 0.4) / fh]);
    if (m.alert) {
      const atex = this.canvasTex(PIN_HEAD_PX, (ctx) => drawAlertRing(ctx, PIN_HEAD_PX));
      const amat = new THREE.SpriteMaterial({ map: atex, sizeAttenuation: false, depthWrite: false, depthTest: false, transparent: true });
      const ring = new THREE.Sprite(amat);
      ring.position.copy(tip);
      ring.scale.set(sc * 0.78, sc * 0.78, 1);
      ring.renderOrder = 3;
      root.add(ring);
      pin.alert = ring;
      pin.sprites!.push(ring);
      pin.textures.push(atex); pin.materials.push(amat);
    }
    return pin;
  }

  /**
   * 0.15.3 framing: switching Moon / Mars / Moon+Mars changes the panel shape; a zoom made in the
   * single view would crop the globe in the narrow side-by-side panel. Restore the default distance
   * (keeping the viewing direction) so the whole body fits.
   */
  refit(): void {
    if (this.body === "Belt") {
      // belt: whole ring back in frame (zoom on a rock in the single view would crop the narrow panel)
      if (this.controls.target.lengthSq() > 1e-6 || this.camera.position.length() < 10) {
        const dir = this.camera.position.clone().sub(this.controls.target).normalize();
        this.controls.target.set(0, 0, 0);
        this.camera.position.copy(dir.multiplyScalar(10.3));
        this.controls.update();
      }
      return;
    }
    const d = this.body === "Moon" ? 2.885 : 2.91;
    if (this.camera.position.length() < d) {
      this.camera.position.setLength(d);
      this.controls.update();
    }
  }

  /** Turn the camera toward a marker, keeping distance. Returns false if not on this body. */
  focus(id: string): boolean {
    const p = this.pins.get(id);
    if (!p) return false;
    if (this.body === "Belt" && p.occ) {
      // belt: orbit the colony's rock, looking at the colony's side
      const c = p.occ.c.clone();
      const out = (p.anchor ?? c).clone().sub(c).normalize();
      this.controls.target.copy(c);
      this.camera.position.copy(c.clone().add(out.multiplyScalar(2.3)).add(new THREE.Vector3(0, 0.6, 0)));
      this.controls.update();
      return true;
    }
    const w = p.pickables[0]!.getWorldPosition(new THREE.Vector3()).normalize();
    this.camera.position.copy(w.multiplyScalar(this.camera.position.length()));
    this.controls.update();
    return true;
  }

  private pick(e: PointerEvent): string | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const labels = this.routeRoot.visible ? this.routeLabels.filter((s) => s.visible && (s.material as THREE.SpriteMaterial).opacity > 0.5) : [];
    const occ = this.occluders();
    const hits = this.ray.intersectObjects([...occ, ...[...this.pins.values()].flatMap((p) => p.pickables), ...labels], false);
    for (const h of hits) {
      if (occ.includes(h.object)) break; // marker behind the globe / rock
      const id = (h.object.userData.id ?? h.object.userData.routeId) as string | undefined;
      if (id) return id;
    }
    return null;
  }

  private hover(e: PointerEvent): void {
    const id = this.pick(e);
    this.canvas.style.cursor = id ? "pointer" : "";
    if (!id) { this.hoverId = null; this.tip.hidden = true; return; }
    if (this.hoverId !== id) {
      this.hoverId = id;
      const rt = this.routeTips.get(id);
      const lines = rt ? rt.lines : this.pins.get(id)!.m.info;
      const color = rt ? rt.color : this.pins.get(id)!.m.color;
      this.tip.innerHTML = "";
      lines.forEach((line, i) => {
        const d = document.createElement("div");
        d.textContent = line;
        if (i === 0) { d.className = "globe-tip-title"; d.style.borderLeftColor = color; }
        this.tip.append(d);
      });
    }
    const r = this.el.getBoundingClientRect();
    this.tip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - 200)}px`;
    this.tip.style.top = `${e.clientY - r.top + 12}px`;
    this.tip.hidden = false;
  }

  frame(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return; // hidden view: skip render
    this.ensureTexture();
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      // Narrow (side-by-side) views: widen vertical FOV so the whole globe fits horizontally.
      const half = THREE.MathUtils.degToRad(20);
      this.camera.fov = w >= h ? 40 : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) / (w / h)));
      this.camera.updateProjectionMatrix();
    }
    this.controls.update();
    const t = performance.now() / 1000;
    // 0.15.3 occlusion: sprites skip the depth test, so hide/fade them by an explicit ray test against the body.
    this.group.updateMatrixWorld();
    const cam = this.camera.position;
    const w0 = new THREE.Vector3();
    let hidden = 0;
    for (const p of this.pins.values()) {
      if (!p.sprites || !p.anchor) continue;
      w0.copy(p.anchor).applyMatrix4(this.group.matrixWorld);
      let vis: number;
      if (p.occ) {
        // limb test against the pin's own body (sphere centred at origin in the helper → shift)
        const c = p.occ.c.clone().applyMatrix4(this.group.matrixWorld);
        vis = limbVisibility(cam.clone().sub(c), w0.clone().sub(c), p.occ.r);
      } else vis = limbVisibility(cam, w0, RADIUS);
      if (vis === 0) hidden++;
      for (const s of p.sprites) {
        s.visible = vis > 0;
        const a = s === p.alert ? 0.25 + 0.75 * Math.abs(Math.sin(t * 2.6)) : 1;
        (s.material as THREE.SpriteMaterial).opacity = a * vis;
      }
    }
    this.el.dataset.hiddenMarkers = String(hidden);
    this.declutterRoutes(h);
    this.renderer.render(this.scene, this.camera);
  }

  /** 0.15.2: partner flags fade when they sit on a pin head/flag or on an earlier label (never cover markers). */
  private declutterRoutes(h: number): void {
    if (!this.routeLabels.length || !this.routeRoot.visible) return;
    const k = h / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); // px per sprite unit
    const v = new THREE.Vector3();
    const toPx = (o: THREE.Object3D) => { o.getWorldPosition(v).project(this.camera); return { x: v.x * h, y: v.y * h, z: v.z }; };
    const heads = [...this.pins.values()].map((p) => p.head && (p.sprites?.[0]?.visible ?? true) ? toPx(p.head) : null).filter((x): x is { x: number; y: number; z: number } => !!x);
    const headR = PIN_SCALE * 0.42 * k + PIN_FLAG_W * k; // ring + own flag
    const labR = ROUTE_FLAG_W * 0.6 * k;
    const placed: { x: number; y: number }[] = [];
    for (const s of this.routeLabels) {
      const p = toPx(s);
      const hitPin = heads.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < headR + labR);
      const hitLab = placed.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < labR * 1.6);
      const occ = s.userData.occ as { c: THREE.Vector3; r: number } | undefined;
      const wp = s.getWorldPosition(new THREE.Vector3());
      let lv: number;
      if (occ) {
        const c = occ.c.clone().applyMatrix4(this.group.matrixWorld);
        lv = limbVisibility(this.camera.position.clone().sub(c), wp.sub(c), occ.r);
      } else lv = limbVisibility(this.camera.position, wp, RADIUS);
      // 0.20.0 late-game crowding: a label on top of an earlier one is hidden (not just dimmed)
      s.visible = lv > 0 && !hitLab;
      (s.material as THREE.SpriteMaterial).opacity = (hitPin ? 0.18 : 1) * lv;
      const badge = s.userData.badge as THREE.Sprite | undefined;
      if (badge) { badge.visible = s.visible; (badge.material as THREE.SpriteMaterial).opacity = (s.material as THREE.SpriteMaterial).opacity; }
      if (!hitPin && !hitLab && lv > 0) placed.push(p);
    }
  }

  private dispose(p: Pin, id: string): void {
    this.group.remove(p.root);
    p.textures.forEach((t) => t.dispose());
    p.materials.forEach((m) => m.dispose());
    p.geos.forEach((g) => g.dispose());
    this.pins.delete(id);
  }
}

function makeStars(count: number): THREE.Points {
  // Fixed-pattern starfield (cosmetic; own tiny LCG, never the sim RNG).
  let s = 1234567;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const th = 2 * Math.PI * rnd(), ph = Math.acos(2 * rnd() - 1), r = 90;
    pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, color: 0xcfd6e6, transparent: true, opacity: 0.8, depthWrite: false }));
}
