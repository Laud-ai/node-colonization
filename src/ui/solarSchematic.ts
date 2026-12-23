/**
 * 0.28.0 — Interactive Schematic Solar System Map (rule `schematicSolarMap`).
 * Pure SVG generator (testable in Node without DOM) showing orbital tracks from
 * Sun → Mercury → Venus → Earth/Moon → Mars → Belt → Jupiter → Saturn (or
 * Earth/Moon → Mars → Belt when `moreBodies` is off), clickable planet discs,
 * cap-fill progress arcs, Solar Nation sovereignty halos, colony pips, and
 * curved inter-body logistics/trade arcs.
 */
import type { Body } from "../types.js";
import type { UiSnapshot } from "../session.js";

export type SchematicSnapshot = Pick<
  UiSnapshot,
  "moreBodies" | "bodyCaps" | "colonies" | "bodyTF" | "interBodyRoutes" | "solarNationBodies" | "selectedId"
>;

interface BodyLayout {
  body: Body;
  label: string;
  x: number;
  y: number;
  r: number;
  orbitR: number;
  fillA: string;
  fillB: string;
  stroke: string;
}

const SUN_X = -110;
const SUN_Y = 270;

const LAYOUT_7: BodyLayout[] = [
  { body: "Mercury", label: "Mercury", x: 145, y: 235, r: 16, orbitR: 258, fillA: "#a39f9a", fillB: "#5a5753", stroke: "#c4c0ba" },
  { body: "Venus",   label: "Venus",   x: 248, y: 318, r: 21, orbitR: 361, fillA: "#ecc46c", fillB: "#a87624", stroke: "#f5d78e" },
  { body: "Moon",    label: "Moon",    x: 392, y: 214, r: 17, orbitR: 505, fillA: "#ccc8be", fillB: "#76726a", stroke: "#e5e1d8" },
  { body: "Mars",    label: "Mars",    x: 506, y: 312, r: 20, orbitR: 618, fillA: "#d86b4c", fillB: "#87331f", stroke: "#f09072" },
  { body: "Belt",    label: "Belt",    x: 622, y: 222, r: 17, orbitR: 734, fillA: "#948e84", fillB: "#4e4a44", stroke: "#b9b3a8" },
  { body: "Jupiter", label: "Jupiter", x: 744, y: 304, r: 28, orbitR: 855, fillA: "#dfba8a", fillB: "#9b643b", stroke: "#f3d5aa" },
  { body: "Saturn",  label: "Saturn",  x: 870, y: 226, r: 24, orbitR: 981, fillA: "#ead7a4", fillB: "#a88f54", stroke: "#f7e8bd" },
];

const LAYOUT_3: BodyLayout[] = [
  { body: "Moon", label: "Moon", x: 312, y: 234, r: 22, orbitR: 424, fillA: "#ccc8be", fillB: "#76726a", stroke: "#e5e1d8" },
  { body: "Mars", label: "Mars", x: 556, y: 300, r: 25, orbitR: 667, fillA: "#d86b4c", fillB: "#87331f", stroke: "#f09072" },
  { body: "Belt", label: "Belt", x: 790, y: 238, r: 21, orbitR: 901, fillA: "#948e84", fillB: "#4e4a44", stroke: "#b9b3a8" },
];

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function polarArc(cx: number, cy: number, r: number, frac: number): string {
  const clamped = Math.max(0.001, Math.min(0.9999, frac));
  const start = -Math.PI / 2;
  const end = start + clamped * Math.PI * 2;
  const x1 = cx + r * Math.cos(start);
  const y1 = cy + r * Math.sin(start);
  const x2 = cx + r * Math.cos(end);
  const y2 = cy + r * Math.sin(end);
  const large = clamped > 0.5 ? 1 : 0;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function renderSolarSchematicSvg(
  snap: SchematicSnapshot,
  opts: { showRoutes?: boolean } = {},
): string {
  const showRoutes = opts.showRoutes !== false;
  const layout = snap.moreBodies ? LAYOUT_7 : LAYOUT_3;
  const pos = new Map<Body, BodyLayout>(layout.map((l) => [l.body, l]));
  const capMap = new Map(snap.bodyCaps.map((b) => [b.body, b]));
  const colsByBody = new Map<Body, SchematicSnapshot["colonies"]>();
  for (const l of layout) colsByBody.set(l.body, []);
  for (const c of snap.colonies) {
    const arr = colsByBody.get(c.body);
    if (arr) arr.push(c);
  }

  const earthX = snap.moreBodies ? 354 : 254;
  const earthY = snap.moreBodies ? 256 : 276;

  // Defs: deep-space gradient, sun glow, planet radial gradients
  const defs = [
    `<radialGradient id="schBg" cx="6%" cy="50%" r="92%"><stop offset="0%" stop-color="#19162a"/><stop offset="45%" stop-color="#0b1020"/><stop offset="100%" stop-color="#05070e"/></radialGradient>`,
    `<radialGradient id="schSun" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fff8d6"/><stop offset="35%" stop-color="#fbbf24"/><stop offset="70%" stop-color="#ea580c" stop-opacity="0.7"/><stop offset="100%" stop-color="#ea580c" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="schEarth" cx="35%" cy="35%" r="65%"><stop offset="0%" stop-color="#60a5fa"/><stop offset="60%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient>`,
    ...layout.map(
      (l) => `<radialGradient id="schGrad${l.body}" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="${l.fillA}"/><stop offset="100%" stop-color="${l.fillB}"/></radialGradient>`,
    ),
  ].join("");

  // Orbital tracks centered on the Sun
  const orbits = layout.map((l) => {
    const isBelt = l.body === "Belt";
    return `<circle class="sch-orbit${isBelt ? " belt" : ""}" cx="${SUN_X}" cy="${SUN_Y}" r="${l.orbitR}" fill="none" stroke="${isBelt ? "#64748b" : "#24304a"}" stroke-width="${isBelt ? 6 : 1}" stroke-dasharray="${isBelt ? "2 6" : "4 5"}" opacity="${isBelt ? 0.35 : 0.7}"/>`;
  }).join("");

  // Subtle Moon sub-orbit around Earth
  const moonPos = pos.get("Moon");
  const earthMoonLink = moonPos
    ? `<line x1="${earthX}" y1="${earthY}" x2="${moonPos.x}" y2="${moonPos.y}" stroke="#334155" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.8"/>`
    : "";

  // Inter-body logistics/trade arcs
  const routePaths = showRoutes
    ? snap.interBodyRoutes
        .filter((r) => pos.has(r.from) && pos.has(r.to))
        .map((r) => {
          const a = pos.get(r.from)!;
          const b = pos.get(r.to)!;
          const mx = (a.x + b.x) / 2;
          const dist = Math.hypot(b.x - a.x, b.y - a.y);
          const bend = Math.min(95, dist * 0.24) * (a.y + b.y > 540 ? 1 : -1);
          const my = (a.y + b.y) / 2 + bend;
          const sw = Math.min(7, 1.4 + Math.sqrt(r.count) * 1.25).toFixed(1);
          const color = r.war ? "#ef4444" : r.majorNationColor || "#60a5fa";
          const tip = `${r.from} ↔ ${r.to}: ${r.count} active route${r.count === 1 ? "" : "s"}${r.war ? " (war / threatened)" : ""}`;
          return `<path class="sch-route${r.war ? " war" : ""}" data-sch-route="${r.from}-${r.to}" d="M ${a.x} ${a.y} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x} ${b.y}" fill="none" stroke="${esc(color)}" stroke-width="${sw}" stroke-linecap="round" opacity="0.72"><title>${esc(tip)}</title></path>`;
        })
        .join("")
    : "";

  // Body nodes with Solar Nation halos, cap arcs, TF rings, planet discs, and colony pips
  const bodyNodes = layout.map((l) => {
    const capInfo = capMap.get(l.body);
    const cols = colsByBody.get(l.body) ?? [];
    const count = capInfo?.count ?? cols.length;
    const cap = capInfo?.cap ?? null;
    const full = cap !== null && count >= cap;
    const tf = snap.bodyTF?.[l.body] ?? 0;
    const sns = snap.solarNationBodies?.[l.body] ?? [];

    // Solar Nation sovereignty halo
    const snHalo = sns.length
      ? `<circle class="sch-sn-halo" cx="${l.x}" cy="${l.y}" r="${l.r + 17}" fill="none" stroke="${esc(sns[0].color)}" stroke-width="2" stroke-dasharray="6 4" opacity="0.85"><title>Solar Nation${sns.length > 1 ? "s" : ""}: ${esc(sns.map((s) => `${s.name} (${s.count})`).join(", "))}</title></circle>`
      : "";

    // Terraforming progress halo
    const tfHalo = tf > 0
      ? `<circle cx="${l.x}" cy="${l.y}" r="${l.r + 11}" fill="none" stroke="${tf >= 10 ? "#34d399" : "#38bdf8"}" stroke-width="${tf >= 10 ? 2 : 1.2}" opacity="${tf >= 10 ? 0.85 : 0.55}"/>`
      : "";

    // Cap progress arc
    const capTrack = cap !== null
      ? `<circle cx="${l.x}" cy="${l.y}" r="${l.r + 6}" fill="none" stroke="#1e293b" stroke-width="3"/>` +
        (count > 0
          ? `<path class="sch-cap-arc${full ? " full" : ""}" d="${polarArc(l.x, l.y, l.r + 6, Math.min(1, count / Math.max(1, cap)))}" fill="none" stroke="${full ? "#f4d675" : "#60a5fa"}" stroke-width="3" stroke-linecap="round"/>`
          : "")
      : "";

    // Saturn tilted rings
    const saturnBack = l.body === "Saturn"
      ? `<ellipse cx="${l.x}" cy="${l.y}" rx="${l.r * 1.9}" ry="${l.r * 0.52}" transform="rotate(-18 ${l.x} ${l.y})" fill="none" stroke="#e9d8a6" stroke-width="4" opacity="0.55"/>`
      : "";
    const saturnFront = l.body === "Saturn"
      ? `<ellipse cx="${l.x}" cy="${l.y}" rx="${l.r * 1.55}" ry="${l.r * 0.4}" transform="rotate(-18 ${l.x} ${l.y})" fill="none" stroke="#c8b37a" stroke-width="2" opacity="0.65"/>`
      : "";

    // Belt rock accents
    const beltRocks = l.body === "Belt"
      ? [-1, 1].map((s, i) => `<circle cx="${l.x + s * 14}" cy="${l.y + (i ? -11 : 12)}" r="3.2" fill="#9ca3af" opacity="0.7"/>`).join("")
      : "";

    // Colony pips arranged cleanly on an orbital ring around the body
    const pipRingR = l.r + 24;
    const maxPips = Math.min(cols.length, 24);
    const pips = cols.slice(0, maxPips).map((c, idx) => {
      const ang = -Math.PI / 2 + (idx / Math.max(1, maxPips)) * Math.PI * 2;
      const px = l.x + Math.cos(ang) * pipRingR;
      const py = l.y + Math.sin(ang) * pipRingR;
      const sel = c.id === snap.selectedId;
      const tip = `${c.name}${c.siteRegion ? ` (${c.siteRegion})` : ""} · ${c.independent ? "Independent" : c.patron} · ${c.specialty} · RP ${c.rp}`;
      return `<circle class="sch-pip${sel ? " selected" : ""}" data-sch-colony="${esc(c.id)}" data-sch-colony-body="${l.body}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${sel ? 4.8 : 3.5}" fill="${esc(c.nationColor || "#94a3b8")}" stroke="${sel ? "#fef08a" : "#0b1020"}" stroke-width="${sel ? 1.8 : 1}"><title>${esc(tip)}</title></circle>`;
    }).join("");

    const capText = cap !== null ? `${count}/${cap}` : `${count}`;
    const snSub = sns.length ? ` · ${sns[0].name}` : "";
    const bodyTip = `${l.label}: ${capText} colonies${tf > 0 ? ` · TF ${tf}` : ""}${snSub} (click to open 3D globe)`;

    return `<g class="sch-body" data-sch-body="${l.body}" role="button" tabindex="0">
      <title>${esc(bodyTip)}</title>
      ${snHalo}${tfHalo}${capTrack}${saturnBack}${beltRocks}
      <circle class="sch-disc" cx="${l.x}" cy="${l.y}" r="${l.r}" fill="url(#schGrad${l.body})" stroke="${l.stroke}" stroke-width="1.3"/>
      ${saturnFront}
      <text class="sch-label" x="${l.x}" y="${l.y + l.r + 40}" text-anchor="middle">${l.label}</text>
      <text class="sch-cap${full ? " full" : ""}" x="${l.x}" y="${l.y + l.r + 53}" text-anchor="middle">${capText}</text>
      ${pips}
    </g>`;
  }).join("");

  // Earth reference marker (non-colonized homeworld)
  const earthNode = `<g class="sch-earth">
    <title>Earth (Homeworld)</title>
    <circle cx="${earthX}" cy="${earthY}" r="11" fill="url(#schEarth)" stroke="#93c5fd" stroke-width="1"/>
    <text class="sch-earth-lbl" x="${earthX}" y="${earthY + 22}" text-anchor="middle">Earth</text>
  </g>`;

  // Sun glow on left edge
  const sunNode = `<g class="sch-sun">
    <title>Sol</title>
    <circle cx="14" cy="${SUN_Y}" r="76" fill="url(#schSun)"/>
    <circle cx="-18" cy="${SUN_Y}" r="48" fill="#fef08a" opacity="0.92"/>
  </g>`;

  const subtitle = snap.moreBodies
    ? "7-body solar system · click any body for its 3D globe · click a colony pip to inspect"
    : "3-body solar system (Moon · Mars · Belt) · click any body for its 3D globe";

  return `<svg class="solar-schematic-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Schematic Solar System Map" data-bodies="${layout.length}" data-more-bodies="${snap.moreBodies}">
  <defs>${defs}</defs>
  <rect width="960" height="540" fill="url(#schBg)"/>
  ${orbits}
  ${sunNode}
  ${earthMoonLink}
  <g class="sch-routes">${routePaths}</g>
  ${earthNode}
  <g class="sch-bodies">${bodyNodes}</g>
  <text class="sch-hint" x="480" y="524" text-anchor="middle">${esc(subtitle)}</text>
</svg>`;
}
