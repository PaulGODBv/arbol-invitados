import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";

/** Un color por rama principal; los descendientes heredan el de su rama. */
export const BRANCH_COLORS = [
  "#ff9aa2", // rosa
  "#6cc2b4", // verde agua
  "#ff9933", // naranja
  "#f5d547", // amarillo
  "#6fb55f", // verde
  "#5b8fd6", // azul
  "#c38bbd", // malva
  "#c89a7a", // arena
  "#e15759", // rojo
  "#bab0ac", // gris piedra
];
export const ROOT_COLOR = "#fafafa";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : parts[0][1] ?? "";
  return (first + last).toUpperCase();
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

export type GraphItem = { id: string; parent: string | null };

type Info = { depth: number; color: string; kids: number; leaves: number };

/** Profundidad, color de rama, nº de hijos y hojas de cada nodo. */
export function treeInfo(items: GraphItem[]) {
  const ids = new Set(items.map((i) => i.id));
  const kids = new Map<string | null, string[]>();
  for (const it of items) {
    const p = it.parent && ids.has(it.parent) ? it.parent : null;
    kids.set(p, [...(kids.get(p) ?? []), it.id]);
  }
  const info = new Map<string, Info>();
  const roots = kids.get(null) ?? [];
  // Una sola raíz: sus hijos abren las ramas de color. Varias raíces: cada raíz es una rama.
  let colorIdx = 0;
  const walk = (id: string, depth: number, color: string): number => {
    const ch = kids.get(id) ?? [];
    const rec: Info = { depth, color, kids: ch.length, leaves: 0 };
    info.set(id, rec);
    let leaves = 0;
    for (const c of ch) {
      const childColor = depth === 0 && roots.length === 1 ? BRANCH_COLORS[colorIdx++ % BRANCH_COLORS.length] : color;
      leaves += walk(c, depth + 1, childColor);
    }
    rec.leaves = Math.max(1, leaves);
    return rec.leaves;
  };
  for (const r of roots) {
    const color = roots.length === 1 ? ROOT_COLOR : BRANCH_COLORS[colorIdx++ % BRANCH_COLORS.length];
    walk(r, roots.length === 1 ? 0 : 1, color);
  }
  return { info, kids, roots };
}

/** Color de rama de cada invitado (mismo cálculo que el grafo). */
export function colorMap(guests: { id: string; parent_id: string | null }[], withHost: boolean) {
  const items: GraphItem[] = guests.map((g) => ({ id: g.id, parent: withHost ? g.parent_id ?? "__host__" : g.parent_id }));
  if (withHost) items.unshift({ id: "__host__", parent: null });
  const { info } = treeInfo(items);
  return new Map([...info.entries()].map(([id, i]) => [id, i.color]));
}

/** Diámetro del círculo según la profundidad y cuántos invitó. */
export function nodeSize(depth: number, kidsCount: number) {
  const base = depth === 0 ? 76 : depth === 1 ? 54 : depth === 2 ? 42 : 34;
  return base + Math.min(kidsCount, 8) * 2;
}

type SimNode = SimulationNodeDatum & { id: string; r: number; depth: number };

/**
 * Layout radial + fuerzas: la raíz al centro, cada rama sale en su propia dirección
 * y la simulación lo deja orgánico (como un grafo de red), sin solaparse.
 */
export function radialForceLayout(items: GraphItem[]) {
  const { info, kids, roots } = treeInfo(items);
  const nodes = new Map<string, SimNode>();
  const RING = 150;

  const seed = (id: string, a0: number, a1: number, depth: number) => {
    const inf = info.get(id)!;
    const angle = (a0 + a1) / 2;
    const radius = depth * RING;
    nodes.set(id, {
      id,
      depth,
      r: nodeSize(depth, inf.kids) / 2,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
    });
    const ch = kids.get(id) ?? [];
    const total = ch.reduce((s, c) => s + info.get(c)!.leaves, 0);
    let a = a0;
    for (const c of ch) {
      const span = ((a1 - a0) * info.get(c)!.leaves) / total;
      seed(c, a, a + span, depth + 1);
      a += span;
    }
  };

  if (roots.length === 1) {
    seed(roots[0], -Math.PI / 2, (3 * Math.PI) / 2, 0);
  } else {
    const total = roots.reduce((s, r) => s + info.get(r)!.leaves, 0);
    let a = -Math.PI / 2;
    for (const r of roots) {
      const span = (2 * Math.PI * info.get(r)!.leaves) / total;
      seed(r, a, a + span, 1);
      a += span;
    }
  }

  const simNodes = [...nodes.values()];
  if (roots.length === 1) {
    const root = nodes.get(roots[0])!;
    root.fx = 0;
    root.fy = 0;
  }
  const links: SimulationLinkDatum<SimNode>[] = items
    .filter((i) => i.parent && nodes.has(i.parent))
    .map((i) => ({ source: i.parent!, target: i.id }));

  const sim = forceSimulation(simNodes)
    .force(
      "link",
      forceLink<SimNode, SimulationLinkDatum<SimNode>>(links)
        .id((d) => d.id)
        .distance((l) => {
          const s = l.source as SimNode;
          const t = l.target as SimNode;
          return s.r + t.r + (s.depth === 0 ? 110 : 60);
        })
        .strength(0.9),
    )
    .force("charge", forceManyBody<SimNode>().strength((d) => (d.depth === 0 ? -900 : -260)))
    .force("collide", forceCollide<SimNode>().radius((d) => d.r + 22).iterations(2))
    .force("x", forceX(0).strength(0.015))
    .force("y", forceY(0).strength(0.015))
    .stop();
  const ticks = Math.min(400, 150 + simNodes.length * 2);
  for (let i = 0; i < ticks; i++) sim.tick();

  const out = new Map<string, { x: number; y: number; r: number; depth: number; color: string; kids: number }>();
  for (const n of simNodes) {
    const inf = info.get(n.id)!;
    out.set(n.id, { x: n.x ?? 0, y: n.y ?? 0, r: n.r, depth: n.depth, color: inf.color, kids: inf.kids });
  }
  return out;
}
