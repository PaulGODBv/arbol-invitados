"use client";

import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { STATUS_LABEL, type Status, type TreeGuest } from "@/lib/types";
import { firstName, initials, radialForceLayout, type GraphItem } from "@/lib/graph";

export const HOST_ID = "__host__";

type NodeData = {
  name: string;
  initials: string;
  label: string;
  status: Status | "root";
  color: string;
  size: number;
  kids: number;
  selected: boolean;
  hit: boolean;
  rootCaption?: string;
};
type CNode = Node<NodeData, "circle">;
type BEdge = Edge<{ color: string; dim: boolean }, "branch">;

/* ---------------- Nodo circular ---------------- */

function CircleNode({ data }: NodeProps<CNode>) {
  const cls = ["cnode", `s-${data.status}`, data.selected && "is-selected", data.hit && "is-hit"]
    .filter(Boolean)
    .join(" ");
  const style = { width: data.size, height: data.size, "--c": data.color } as CSSProperties;
  return (
    <div className={cls} style={style}>
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <div className="cnode-circle">
        <span className="cnode-initials" style={{ fontSize: Math.round(data.size * 0.3) }}>
          {data.initials}
        </span>
        {data.status !== "root" && <span className="cnode-status" />}
      </div>
      <div className="cnode-label">{data.label}</div>
      <div className="cnode-tip" role="tooltip">
        <b>{data.name}</b>
        <span>
          {data.status === "root" ? data.rootCaption : STATUS_LABEL[data.status]}
          {data.kids > 0 && ` · ${data.kids} inv.`}
        </span>
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

/* ---------------- Arista curva ---------------- */

function BranchEdge({ sourceX, sourceY, targetX, targetY, data }: EdgeProps<BEdge>) {
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const cx = (sourceX + targetX) / 2 - dy * 0.14;
  const cy = (sourceY + targetY) / 2 + dx * 0.14;
  return (
    <BaseEdge
      path={`M${sourceX},${sourceY} Q${cx},${cy} ${targetX},${targetY}`}
      style={{
        stroke: data?.color ?? "#464646",
        strokeOpacity: data?.dim ? 0.25 : 0.55,
        strokeWidth: 1.25,
        strokeDasharray: data?.dim ? "3 4" : undefined,
      }}
    />
  );
}

const nodeTypes = { circle: CircleNode };
const edgeTypes = { branch: BranchEdge };

/* ---------------- Grafo ---------------- */

type Props = {
  guests: TreeGuest[];
  /** Si se da, el anfitrión va al centro y de él cuelgan los que no tienen padre. */
  hostName?: string;
  /** Texto del tooltip de la raíz. */
  rootCaption?: string;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  focus?: { id: string; n: number } | null;
  hits?: Set<string>;
  /** Cambiarlo vuelve a colocar todos los nodos. */
  relayout?: number;
};

type Item = GraphItem & { name: string; status: Status | "root" };

function Flow({
  guests,
  hostName,
  rootCaption = "Anfitrión",
  selectedId = null,
  onSelect,
  focus,
  hits,
  relayout = 0,
}: Props) {
  const rf = useReactFlow();

  const items: Item[] = useMemo(() => {
    const list: Item[] = guests.map((g) => ({
      id: g.id,
      name: g.name,
      status: g.status,
      parent: hostName ? g.parent_id ?? HOST_ID : g.parent_id,
    }));
    if (hostName) return [{ id: HOST_ID, name: hostName, status: "root", parent: null }, ...list];
    // Sin anfitrión, la raíz (el propio invitado) va al centro
    return list.map((i) => (i.parent === null ? { ...i, status: "root" } : i));
  }, [guests, hostName]);

  // La posición solo depende de la forma del árbol, no de estados ni selección
  const shapeKey = items.map((i) => `${i.id}<${i.parent ?? ""}`).join("|") + `#${relayout}`;
  const layout = useMemo(
    () => radialForceLayout(items),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shapeKey],
  );
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const build = (prev: CNode[] | null): CNode[] => {
    // Si solo cambian datos (estado, selección), se respetan los nodos que hayas arrastrado
    const prevPos = prev ? new Map(prev.map((n) => [n.id, n.position])) : null;
    return [...layout.entries()].map(([id, p]) => {
      const it = byId.get(id)!;
      const size = p.r * 2;
      return {
        id,
        type: "circle",
        position: prevPos?.get(id) ?? { x: p.x - p.r, y: p.y - p.r },
        width: size,
        height: size,
        zIndex: 10 - Math.min(p.depth, 9),
        data: {
          name: it.name,
          initials: initials(it.name),
          label: p.depth <= 1 ? it.name : firstName(it.name),
          status: it.status,
          color: p.color,
          size,
          kids: p.kids,
          selected: id === selectedId,
          hit: !!hits?.has(id),
          rootCaption,
        },
      };
    });
  };

  // Los nodos existen desde el primer render, así el encuadre inicial (fitView) es correcto
  const [nodes, setNodes, onNodesChange] = useNodesState<CNode>(build(null));
  const lastLayout = useRef(layout);

  useEffect(() => {
    const fresh = lastLayout.current !== layout;
    lastLayout.current = layout;
    setNodes((prev) => build(fresh ? null : prev));
    if (!fresh) return;
    // Nueva forma del grafo: reencuadrar cuando los nodos ya están colocados
    const t = setTimeout(() => rf.fitView({ padding: "48px", duration: 400, maxZoom: 1.2 }), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, byId, selectedId, hits, rootCaption, setNodes, rf]);

  const edges: BEdge[] = useMemo(
    () =>
      items
        .filter((i) => i.parent && layout.has(i.parent))
        .map((i) => ({
          id: `${i.parent}->${i.id}`,
          source: i.parent!,
          target: i.id,
          type: "branch",
          data: { color: layout.get(i.id)?.color ?? "#464646", dim: i.status === "rechazado" },
        })),
    [items, layout],
  );

  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(
      () => rf.fitView({ nodes: [{ id: focus.id }], duration: 500, maxZoom: 1.3, padding: "140px" }),
      30,
    );
    return () => clearTimeout(t);
  }, [focus, rf]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      forceColorMode="dark"
      onNodeClick={(_, n) => onSelect?.(n.id)}
      onPaneClick={() => onSelect?.(null)}
      nodesConnectable={false}
      elementsSelectable={false}
      fitView
      fitViewOptions={{ padding: "48px", maxZoom: 1.2 }}
      minZoom={0.05}
      maxZoom={2.5}
    >
      <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#262626" />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

export default function GuestTree(props: Props) {
  return (
    <ReactFlowProvider>
      <Flow {...props} />
    </ReactFlowProvider>
  );
}
