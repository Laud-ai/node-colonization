/**
 * 0.13.1 — Pin marker head (Tiago's design): bloc-colored head (Independent = white
 * with black outline), bold level number, fervor ring toward the independence
 * threshold (green → amber → red), specialty badge, alert overlays.
 * Pure Canvas2D; no game state.
 */
import { NODE_COLORS } from "../nodes.js";
import type { NodeType } from "../types.js";

export interface PinStyle {
  level: number; color: string; independent: boolean;
  /** 0..1 of the independence threshold; null = no ring (Independents). */
  fervor: number | null;
  specialty: NodeType;
  selected?: boolean;
  /** Crossed swords: invasion / proxy war involvement. */
  war?: boolean;
  /** Dashed outline: founded this turn. */
  fresh?: boolean;
  /** 0.17.0: Oxygen crisis badge (bottom-right, "O₂" on a red disc). */
  o2Crisis?: boolean;
  /** 0.19.0: nomad camp (tent on a brown disc, top-left). */
  camp?: boolean;
  /** 0.19.0: marked Oxygen hoarder (black disc, amber "H", top-left). */
  hoarder?: boolean;
  /** 0.31.0 (rule colonyIconFix): render Independent pin with its deterministic non-white nation color. */
  useNationColorForIndep?: boolean;
  /** 0.35.0: visible Nomad Horde threat marker ("stirring" | "major"). */
  horde?: "stirring" | "major";
}

/** Short specialty codes for the badge (legend in the Rules tab / tooltip). */
export const SPECIALTY_CODE: Record<NodeType, string> = {
  Resources: "Rs", Infrastructure: "In", Water: "H₂O", Oxygen: "O₂", Food: "Fd", Energy: "En",
  Population: "Pp", Culture: "Cu", Ideology: "Id", Money: "$", Logistics: "Lg", Science: "Sc",
  Production: "Pr", Military: "Mil", Stability: "St", Subversion: "Sv", Terraforming: "TF",
  Thrust: "Th", Projects: "Pj",
};

export function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const f = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  const n = parseInt(f, 16);
  if (Number.isNaN(n)) return 0.5;
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

/** Halo/outline that contrasts with the fill (dark fills get a light halo on the grey Moon). */
export function haloFor(color: string): string {
  return luminance(color) < 0.18 ? "#f1f5f9" : "#0b1020";
}

/** Fervor ring color: green → amber → red as it nears the threshold. */
export function fervorColor(f: number): string {
  if (f >= 0.8) return "#ef4444";
  if (f >= 0.5) return "#f59e0b";
  return "#22c55e";
}

/**
 * 0.15.1 non-colour fervor cue (colourblind-safe): lit segments of a 3-segment ring
 * (1 = <50%, 2 = 50–80%, 3 = ≥80% of the threshold) + a dashed outer ring when critical (≥90%).
 */
export const FERVOR_CRITICAL = 0.9;
export function fervorCue(f: number): { segments: 0 | 1 | 2 | 3; critical: boolean } {
  const x = Math.max(0, Math.min(1, f));
  const segments = x <= 0 ? 0 : x < 0.5 ? 1 : x < 0.8 ? 2 : 3;
  return { segments, critical: x >= FERVOR_CRITICAL };
}

export function drawPinHead(ctx: CanvasRenderingContext2D, size: number, p: PinStyle): void {
  const c = size / 2;
  const R = size * 0.27; // head radius
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  if (p.horde) {
    // Stark crimson/obsidian diamond threat marker for stirring/major Nomad Hordes
    const r = p.horde === "major" ? R * 1.25 : R * 1.05;
    ctx.beginPath();
    ctx.moveTo(c, c - r);
    ctx.lineTo(c + r, c);
    ctx.lineTo(c, c + r);
    ctx.lineTo(c - r, c);
    ctx.closePath();
    ctx.fillStyle = p.horde === "major" ? "#dc2626" : "#991b1b";
    ctx.fill();
    ctx.lineWidth = size * 0.06;
    ctx.strokeStyle = p.horde === "major" ? "#fde047" : "#fca5a5";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.round(size * 0.28)}px system-ui,sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.horde === "major" ? "🔥" : "☠", c, c + size * 0.01);
    ctx.restore();
    return;
  }
    const fill = p.independent && !p.useNationColorForIndep ? "#ffffff" : p.color;
  const outline = p.independent ? (p.useNationColorForIndep ? "#f8fafc" : "#000000") : haloFor(p.color);

  // Fervor ring: 3 segments clockwise from 12 o'clock; lit count + colour (0.15.1 non-colour cue)
  const ringR = R + size * 0.075;
  if (p.fervor !== null) {
    const f = Math.max(0, Math.min(1, p.fervor));
    const cue = fervorCue(f);
    const gap = 0.32, seg = (Math.PI * 2) / 3;
    ctx.lineWidth = size * 0.055;
    ctx.lineCap = "butt";
    for (let i = 0; i < 3; i++) {
      const a0 = -Math.PI / 2 + i * seg + gap / 2, a1 = a0 + seg - gap;
      ctx.strokeStyle = i < cue.segments ? fervorColor(f) : "rgba(10,14,24,0.75)";
      ctx.beginPath(); ctx.arc(c, c, ringR, a0, a1); ctx.stroke();
    }
    if (cue.critical) {
      ctx.lineWidth = size * 0.022;
      ctx.strokeStyle = "#ffffff";
      ctx.setLineDash([size * 0.045, size * 0.035]);
      ctx.beginPath(); ctx.arc(c, c, ringR + size * 0.058, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Halo for readability on light/dark ground
  ctx.shadowColor = outline === "#f1f5f9" ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.85)";
  ctx.shadowBlur = size * 0.05;
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;

  // Outline: dashed when founded this turn
  ctx.lineWidth = size * (p.selected ? 0.045 : 0.03);
  ctx.strokeStyle = p.selected ? "#2ee9f0" : outline;
  if (p.fresh) ctx.setLineDash([size * 0.05, size * 0.035]);
  ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  // Level number
  const text = String(p.level);
  ctx.fillStyle = p.independent ? "#000" : luminance(fill) > 0.35 ? "#0b1020" : "#ffffff";
  ctx.font = `800 ${Math.round(R * (text.length > 1 ? 1.05 : 1.3))}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, c, c + R * 0.06);

  // Specialty badge (top-right)
  const br = size * 0.115, bx = c + R * 0.92, by = c - R * 0.92;
  ctx.fillStyle = NODE_COLORS[p.specialty] || "#94a3b8";
  ctx.strokeStyle = "#0b1020"; ctx.lineWidth = size * 0.018;
  ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const code = SPECIALTY_CODE[p.specialty] || "?";
  ctx.fillStyle = luminance(ctx.fillStyle as string) > 0.35 ? "#0b1020" : "#fff";
  ctx.font = `700 ${Math.round(br * (code.length > 2 ? 0.8 : 1.05))}px system-ui, sans-serif`;
  ctx.fillText(code, bx, by + br * 0.06);

  // Crossed swords (bottom-left)
  if (p.war) {
    const sx = c - R * 0.95, sy = c + R * 0.95, sr = size * 0.1;
    ctx.fillStyle = "#7f1d1d"; ctx.strokeStyle = "#fff"; ctx.lineWidth = size * 0.014;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = size * 0.022; ctx.lineCap = "round"; ctx.strokeStyle = "#fde68a";
    const d = sr * 0.6;
    ctx.beginPath(); ctx.moveTo(sx - d, sy - d); ctx.lineTo(sx + d, sy + d); ctx.moveTo(sx + d, sy - d); ctx.lineTo(sx - d, sy + d); ctx.stroke();
    ctx.lineWidth = size * 0.016;
    ctx.beginPath(); ctx.moveTo(sx - d * 0.2, sy + d * 0.6); ctx.lineTo(sx - d * 0.8, sy); ctx.moveTo(sx + d * 0.2, sy + d * 0.6); ctx.lineTo(sx + d * 0.8, sy); ctx.stroke();
  }
  // Oxygen crisis (bottom-right): red disc, cyan ring, "O₂"
  if (p.o2Crisis) {
    const ox = c + R * 0.95, oy = c + R * 0.95, or = size * 0.11;
    ctx.fillStyle = "#b91c1c"; ctx.strokeStyle = "#67e8f9"; ctx.lineWidth = size * 0.02;
    ctx.beginPath(); ctx.arc(ox, oy, or, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(or * 0.95)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("O₂", ox, oy + or * 0.06);
  }
  // 0.19.0 nomad camp (top-left): brown disc + tent
  if (p.camp) {
    const tx = c - R * 0.95, ty = c - R * 0.95, tr = size * 0.12;
    ctx.fillStyle = "#78350f"; ctx.strokeStyle = "#fde68a"; ctx.lineWidth = size * 0.016;
    ctx.setLineDash([size * 0.03, size * 0.02]);
    ctx.beginPath(); ctx.arc(tx, ty, tr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#fde68a";
    ctx.beginPath(); ctx.moveTo(tx, ty - tr * 0.62); ctx.lineTo(tx + tr * 0.62, ty + tr * 0.5); ctx.lineTo(tx - tr * 0.62, ty + tr * 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#78350f";
    ctx.beginPath(); ctx.moveTo(tx, ty - tr * 0.05); ctx.lineTo(tx + tr * 0.2, ty + tr * 0.5); ctx.lineTo(tx - tr * 0.2, ty + tr * 0.5); ctx.closePath(); ctx.fill();
  } else if (p.hoarder) {
    const hx = c - R * 0.95, hy = c - R * 0.95, hr = size * 0.1;
    ctx.fillStyle = "#111827"; ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = size * 0.016;
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#f59e0b"; ctx.font = `800 ${Math.round(hr * 1.1)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("H", hx, hy + hr * 0.06);
  }
  ctx.restore();
}

/** Alert ring (pulsed by the globe via opacity/scale). */
export function drawAlertRing(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.lineWidth = size * 0.05;
  ctx.strokeStyle = "#ff3b3b";
  ctx.shadowColor = "#ff3b3b"; ctx.shadowBlur = size * 0.06;
  ctx.beginPath(); ctx.arc(c, c, size * 0.43, 0, Math.PI * 2); ctx.stroke();
}

/** Stem height (world units above the surface) by tier: L1–4 short, L5–9 medium, L10+ tall. */
export function stemHeight(level: number): number {
  return level >= 10 ? 0.16 : level >= 5 ? 0.1 : 0.055;
}
