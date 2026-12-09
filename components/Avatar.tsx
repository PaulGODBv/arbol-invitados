import type { CSSProperties } from "react";
import { initials } from "@/lib/graph";
import type { Status } from "@/lib/types";

type Props = { name: string; color: string; status?: Status | "root"; size?: number };

/** Mismo círculo que los nodos del grafo, para listas y paneles. */
export default function Avatar({ name, color, status = "root", size = 36 }: Props) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.34), "--c": color } as CSSProperties;
  return (
    <span className={`avatar s-${status}`} style={style} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** Varias personas superpuestas (vista previa de una rama). */
export function AvatarStack({
  people,
  max = 5,
  size = 28,
}: {
  people: { id: string; name: string; color: string; status: Status }[];
  max?: number;
  size?: number;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="avatar-stack">
      {shown.map((p) => (
        <Avatar key={p.id} name={p.name} color={p.color} status={p.status} size={size} />
      ))}
      {extra > 0 && (
        <span className="avatar avatar-more" style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}>
          +{extra}
        </span>
      )}
    </span>
  );
}
