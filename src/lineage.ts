/**
 * 0.24.0 Lineage: ideology / culture family trees from the event log + per-turn snapshots.
 * Import arrows are their own thin style; dropped ideas pair with their replacements;
 * turns are spaced for real time with empty stretches collapsed; starting ideas group by bloc;
 * a renamed drift is a branch from its parent; selected-colony view is a belief/culture timeline.
 */
import type { GameEvent, TurnSnapshot } from "./types.js";

export type LineageKind = "ideology" | "culture";
export type LineageEdgeKind = "blend" | "shift" | "adopt" | "import";
export interface LineageSite { colonyId: string; name: string; turn: number; how: string }
export interface LineageNode {
  tag: string; first: number; sites: LineageSite[]; x: number; y: number; lane: number;
  bloc?: string;
  /** 0.24.1: "creole" (blend of two heritages) / "new-people" (ethnogenesis or creole). */
  marks?: string[];
}
export interface LineageEdge {
  from: string; to: string; kind: LineageEdgeKind; sites: LineageSite[]; first: number;
  label?: string;
}
export interface LineageGap { afterTurn: number; untilTurn: number; y: number }
export interface LineageBeat {
  turn: number; kind: LineageKind; how: string; from?: string; to: string;
  text: string; colonyId: string; name: string;
}
export interface Lineage {
  kind: LineageKind; colonyId: string | null; nodes: LineageNode[]; edges: LineageEdge[];
  turns: number[]; gaps: LineageGap[]; timeline?: LineageBeat[];
}
export interface LineageSource { events?: GameEvent[]; timeline?: TurnSnapshot[] }

const HOW: Record<string, string> = { creole: "blend", blend: "blend", overwrite: "overwrite", shift: "shift", import: "import", develop: "develop", ethnogenesis: "ethnogenesis", modifier: "shift" };

export function buildLineage(src: LineageSource, kind: LineageKind, colonyId: string | null = null): Lineage {
  const nodes = new Map<string, LineageNode>();
  const edges = new Map<string, LineageEdge>();
  const site = (tag: string, s: LineageSite, bloc?: string) => {
    let n = nodes.get(tag);
    if (!n) {
      n = { tag, first: s.how === "parent" ? s.turn - 0.5 : s.turn, sites: [], x: 0, y: 0, lane: 0, bloc };
      nodes.set(tag, n);
    }
    n.first = Math.min(n.first, s.how === "parent" ? s.turn - 0.5 : s.turn);
    if (bloc && !n.bloc) n.bloc = bloc;
    if (!n.sites.some((x) => x.colonyId === s.colonyId && x.turn === s.turn && x.how === s.how)) n.sites.push(s);
  };
  const edge = (from: string, to: string, k: LineageEdgeKind, s: LineageSite, label?: string) => {
    if (from === to) return;
    const key = `${from}→${to}`;
    let e = edges.get(key);
    if (!e) { e = { from, to, kind: k, sites: [], first: s.turn, label }; edges.set(key, e); }
    if (k === "blend" || (k === "shift" && e.kind === "adopt") || (k === "import" && e.kind === "adopt")) e.kind = k;
    if (label && !e.label) e.label = label;
    e.first = Math.min(e.first, s.turn);
    if (!e.sites.some((x) => x.colonyId === s.colonyId && x.turn === s.turn)) e.sites.push(s);
  };

  const founderBloc = new Map<string, string>();
  const seen = new Set<string>();
  for (const snap of src.timeline ?? []) for (const c of snap.cols) {
    if (seen.has(c.id) || (colonyId && c.id !== colonyId)) continue;
    seen.add(c.id);
    founderBloc.set(c.id, c.patron);
    for (const t of c[kind]) site(t, { colonyId: c.id, name: c.name, turn: snap.turn, how: "founded" }, c.patron);
  }

  for (const ev of src.events ?? []) {
    if (ev.type !== kind) continue;
    const id = ev.colonies[0];
    if (!id || (colonyId && id !== colonyId)) continue;
    const name = ev.names[0] ?? id;
    const before = (ev.before?.[kind] as string[] | undefined) ?? [];
    const after = (ev.after?.[kind] as string[] | undefined) ?? [];
    const added = after.filter((t) => !before.includes(t));
    const removed = before.filter((t) => !after.includes(t));
    const how = (ev.tags ?? []).map((t) => HOW[t]).find(Boolean) ?? "shift";
    const srcCol = ev.colonies[1];
    const srcName = ev.names[1] ?? ev.blocs[1] ?? ev.parents?.[0];
    const importLabel = how === "import" && srcName ? `${srcName} → ${name}` : undefined;
    const s = (t: string): LineageSite => ({ colonyId: id, name, turn: ev.turn, how });

    const mark = (tag: string | undefined) => {
      if (!tag) return;
      const n = nodes.get(tag);
      if (!n) return;
      const m = (n.marks ??= []);
      if ((ev.tags ?? []).includes("creole") && !m.includes("creole")) m.push("creole");
      if (((ev.tags ?? []).includes("creole") || (ev.tags ?? []).includes("ethnogenesis")) && !m.includes("new-people")) m.push("new-people");
    };
    if (how === "blend") {
      const result = added[0] ?? after[0];
      if (result) {
        site(result, s(result), founderBloc.get(id));
        mark(result);
        for (const p of ev.parents ?? []) {
          site(p, { ...s(p), how: "parent" }, founderBloc.get(id));
          edge(p, result, "blend", s(result));
        }
      }
      continue;
    }

    for (const t of added) site(t, s(t), founderBloc.get(id));
    if ((ev.tags ?? []).includes("ethnogenesis")) mark(added[0] ?? after[0]);

    if (how === "import") {
      const imported = ev.parents?.[0] ?? added[0];
      if (imported) site(imported, s(imported), founderBloc.get(srcCol ?? id));
      // receiver's lead tag → imported idea (or the added tag), thin import style
      const from = (before[0] && imported && before[0] !== imported) ? before[0] : undefined;
      const to = imported ?? added[0];
      if (from && to) edge(from, to, "import", s(to), importLabel);
      else if (added[0] && ev.parents?.[0] && ev.parents[0] !== added[0]) {
        edge(ev.parents[0], added[0], "import", s(added[0]), importLabel);
      }
      continue;
    }

    // 0.24.2: for culture, only link lead→lead shifts (don't zip minority heritage tags into false shift edges).
    let nPair = 0;
    if (kind === "culture") {
      if (before[0] && after[0] && before[0] !== after[0]) {
        edge(before[0], after[0], "shift", s(after[0]));
        nPair = 1;
      }
    } else {
      // Pair each dropped idea with its replacement (zip). No bipartite A→C/A→D/B→C/B→D.
      nPair = Math.min(removed.length, added.length);
      for (let i = 0; i < nPair; i++) edge(removed[i]!, added[i]!, "shift", s(added[i]!));
    }
    if (nPair === 0 && added.length && colonyId && before[0]) {
      for (const t of added) edge(before[0], t, "adopt", s(t));
    }
  }

  for (const n of nodes.values()) n.sites.sort((a, b) => a.turn - b.turn || a.name.localeCompare(b.name));
  for (const e of edges.values()) e.sites.sort((a, b) => a.turn - b.turn || a.name.localeCompare(b.name));
  const list = [...nodes.values()].sort((a, b) => a.first - b.first || a.tag.localeCompare(b.tag));
  const el = [...edges.values()].filter((e) => nodes.has(e.from) && nodes.has(e.to)).sort((a, b) => a.first - b.first || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  const { turns, gaps } = layout(list, el);
  const out: Lineage = { kind, colonyId, nodes: list, edges: el, turns, gaps };
  if (colonyId) out.timeline = colonyTimeline(src, colonyId);
  return out;
}

/** Map real turns onto compact rows, collapsing empty stretches. */
function timeMap(values: number[]): { yOf: (t: number) => number; turns: number[]; gaps: LineageGap[] } {
  const turns = [...new Set(values.map((t) => Math.round(t * 2) / 2))].sort((a, b) => a - b);
  const yOfRaw = new Map<number, number>();
  const gaps: LineageGap[] = [];
  let y = 0;
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i]!;
    if (i > 0) {
      const prev = turns[i - 1]!;
      const jump = t - prev;
      if (jump > 1.5) {
        y += 1.3;
        gaps.push({ afterTurn: prev, untilTurn: t, y: y - 0.65 });
      } else {
        y += Math.max(1.0, jump);
      }
    }
    yOfRaw.set(t, y);
  }
  const yOf = (t: number) => {
    if (yOfRaw.has(t)) return yOfRaw.get(t)!;
    // interpolate between neighbours
    let lo = turns[0] ?? 0, hi = turns[turns.length - 1] ?? 0;
    for (const x of turns) { if (x <= t) lo = x; if (x >= t && hi === (turns[turns.length - 1] ?? 0)) { hi = x; break; } }
    const yl = yOfRaw.get(lo) ?? 0, yh = yOfRaw.get(hi) ?? yl;
    if (hi === lo) return yl;
    return yl + (yh - yl) * ((t - lo) / (hi - lo));
  };
  return { yOf, turns, gaps };
}

function crossingCount(nodes: LineageNode[], edges: LineageEdge[]): number {
  const lane = new Map(nodes.map((n) => [n.tag, n.lane]));
  const y = new Map(nodes.map((n) => [n.tag, n.y]));
  let c = 0;
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i]!;
    const a0 = lane.get(a.from), a1 = lane.get(a.to), ay0 = y.get(a.from), ay1 = y.get(a.to);
    if (a0 == null || a1 == null || ay0 == null || ay1 == null) continue;
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j]!;
      const b0 = lane.get(b.from), b1 = lane.get(b.to), by0 = y.get(b.from), by1 = y.get(b.to);
      if (b0 == null || b1 == null || by0 == null || by1 == null) continue;
      const overlap = Math.max(ay0, ay1) > Math.min(by0, by1) && Math.max(by0, by1) > Math.min(ay0, ay1);
      if (!overlap) continue;
      if ((a0 - b0) * (a1 - b1) < 0) c++;
    }
  }
  return c;
}

function layout(nodes: LineageNode[], edges: LineageEdge[]): { turns: number[]; gaps: LineageGap[] } {
  const { yOf, turns, gaps } = timeMap(nodes.map((n) => n.first));
  for (const n of nodes) n.y = yOf(n.first);

  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  for (const e of edges) {
    (parents.get(e.to) ?? parents.set(e.to, []).get(e.to)!).push(e.from);
    (children.get(e.from) ?? children.set(e.from, []).get(e.from)!).push(e.to);
  }
  const byTag = new Map(nodes.map((n) => [n.tag, n]));

  // Starting ideas grouped by bloc, then tag.
  const roots = nodes.filter((n) => !(parents.get(n.tag) ?? []).some((p) => byTag.has(p)));
  const blocOf = (n: LineageNode) => n.bloc ?? "—";
  roots.sort((a, b) => blocOf(a).localeCompare(blocOf(b)) || a.tag.localeCompare(b.tag) || a.first - b.first);
  const laneYs: number[][] = [];
  const used = new Set<string>();
  const laneFree = (l: number, y: number) => !(laneYs[l] ?? []).some((ey) => Math.abs(ey - y) < 0.99);
  const assign = (n: LineageNode, lane: number) => {
    n.lane = lane; n.x = lane; used.add(n.tag);
    (laneYs[lane] ??= []).push(n.y);
  };
  for (const n of roots) {
    let lane = laneYs.findIndex((_, l) => laneFree(l, n.y));
    if (lane < 0) lane = laneYs.length;
    assign(n, lane);
  }
  const rest = nodes.filter((n) => !used.has(n.tag)).sort((a, b) => a.first - b.first || a.tag.localeCompare(b.tag));
  for (const n of rest) {
    const ps = (parents.get(n.tag) ?? []).map((p) => byTag.get(p)).filter((x): x is LineageNode => !!x);
    let lane = -1;
    if (ps.length) {
      const avg = ps.reduce((s, p) => s + p.lane, 0) / ps.length;
      const preferred = Math.round(avg);
      const free = (l: number) => laneFree(l, n.y);
      if (free(preferred)) lane = preferred;
      else {
        for (let d = 1; d < 24; d++) {
          if (preferred - d >= 0 && free(preferred - d)) { lane = preferred - d; break; }
          if (free(preferred + d)) { lane = preferred + d; break; }
        }
      }
    }
    if (lane < 0) { lane = laneYs.findIndex((_, l) => laneFree(l, n.y)); if (lane < 0) lane = laneYs.length; }
    assign(n, lane);
  }

  // A few adjacent-swap passes to cut crossings, keeping y fixed.
  const maxLane = Math.max(0, ...nodes.map((n) => n.lane));
  for (let pass = 0; pass < 4; pass++) {
    let improved = false;
    for (let l = 0; l < maxLane; l++) {
      const a = nodes.filter((n) => n.lane === l);
      const b = nodes.filter((n) => n.lane === l + 1);
      if (!a.length || !b.length) continue;
      const before = crossingCount(nodes, edges);
      for (const n of a) { n.lane = l + 1; n.x = n.lane; }
      for (const n of b) { n.lane = l; n.x = n.lane; }
      const after = crossingCount(nodes, edges);
      if (after < before) improved = true;
      else {
        for (const n of a) { n.lane = l; n.x = n.lane; }
        for (const n of b) { n.lane = l + 1; n.x = n.lane; }
      }
    }
    if (!improved) break;
  }
  return { turns, gaps };
}

export function colonyTimeline(src: LineageSource, colonyId: string): LineageBeat[] {
  const beats: LineageBeat[] = [];
  const seen = new Set<string>();
  for (const snap of src.timeline ?? []) {
    const c = snap.cols.find((x) => x.id === colonyId);
    if (!c || seen.has("founded")) continue;
    seen.add("founded");
    for (const kind of ["ideology", "culture"] as const) {
      if (!c[kind][0]) continue;
      beats.push({
        turn: snap.turn, kind, how: "founded", to: c[kind][0]!, colonyId, name: c.name,
        text: `Founded with ${kind} ${c[kind].join(" / ")}.`,
      });
    }
  }
  for (const ev of src.events ?? []) {
    if (ev.type !== "ideology" && ev.type !== "culture") continue;
    if (ev.colonies[0] !== colonyId) continue;
    const kind = ev.type;
    const before = (ev.before?.[kind] as string[] | undefined) ?? [];
    const after = (ev.after?.[kind] as string[] | undefined) ?? [];
    const how = (ev.tags ?? []).map((t) => HOW[t]).find(Boolean) ?? ev.tags?.[0] ?? "shift";
    const from = before.filter((t) => !after.includes(t))[0] ?? before[0];
    const to = after.filter((t) => !before.includes(t))[0] ?? after[0] ?? "";
    beats.push({
      turn: ev.turn, kind, how, from, to, colonyId, name: ev.names[0] ?? colonyId,
      text: ev.text || `${how}: ${from ?? "—"} → ${to}`,
    });
  }
  beats.sort((a, b) => a.turn - b.turn || a.kind.localeCompare(b.kind) || a.how.localeCompare(b.how));
  return beats;
}
