"use client";

import { useMemo, useState } from "react";
import { STATUS_LABEL, type Status } from "@/lib/types";
import { BRANCH_COLORS, ROOT_COLOR } from "@/lib/graph";
import Avatar from "./Avatar";

type Person = { id: string; name: string; status: Status };
type Filter = "todos" | "confirmado" | "pendiente";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "confirmado", label: "Confirmados" },
  { key: "pendiente", label: "Pendientes" },
];

/** Color estable por persona (no revela a qué rama pertenece). */
function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BRANCH_COLORS[h % BRANCH_COLORS.length];
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/**
 * Todos los invitados del evento con su estado (confirmado o pendiente), sin la red de quién
 * invitó a quién. Quien dijo que no va no se lista (el servidor ya no lo envía).
 */
export default function PeopleList({ people, meId, hostName }: { people: Person[]; meId: string; hostName: string }) {
  const [filter, setFilter] = useState<Filter>("todos");
  const [q, setQ] = useState("");

  const counts = useMemo(() => {
    const c = { todos: 0, confirmado: 0, pendiente: 0 };
    for (const p of people) {
      if (p.status === "rechazado") continue;
      c.todos++;
      c[p.status]++;
    }
    return c;
  }, [people]);

  const needle = fold(q);
  const shown = people.filter(
    (p) => (filter === "todos" || p.status === filter) && (!needle || fold(p.name).includes(needle)),
  );

  return (
    <section className="panel-card">
      <div className="card-head">
        <h2>Lista de invitados</h2>
        <span className="muted small">
          {counts.confirmado} de {counts.todos} confirmados
        </span>
      </div>

      <div className="people-tools">
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.key} className={`chip ${filter === f.key ? "on" : ""}`} onClick={() => setFilter(f.key)}>
              {f.label} <span className="muted">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        {people.length > 8 && (
          <input
            className="input"
            type="search"
            placeholder="Buscar nombre…"
            aria-label="Buscar invitado"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        )}
      </div>

      <ul className="people-list">
        {filter === "todos" && !needle && (
          <li>
            <Avatar name={hostName} color={ROOT_COLOR} size={32} />
            <span className="people-name">{hostName}</span>
            <span className="muted small">Anfitrión</span>
          </li>
        )}
        {shown.map((p) => (
          <li key={p.id} className={p.id === meId ? "me" : ""}>
            <Avatar name={p.name} color={colorFor(p.id)} status={p.status} size={32} />
            <span className="people-name">
              {p.name}
              {p.id === meId && <span className="muted small"> (tú)</span>}
            </span>
            <span className={`status-pill s-${p.status}`}>
              <span className="dot" /> {STATUS_LABEL[p.status]}
            </span>
          </li>
        ))}
        {shown.length === 0 && <li className="muted small">Nadie por aquí.</li>}
      </ul>
    </section>
  );
}
