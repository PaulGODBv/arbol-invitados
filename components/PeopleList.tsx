"use client";

import { useMemo, useState } from "react";
import { STATUS_LABEL, type Status } from "@/lib/types";
import { BRANCH_COLORS, ROOT_COLOR } from "@/lib/graph";
import Avatar from "./Avatar";

type Person = { id: string; name: string; status: Status };
type Filter = "todos" | Status;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "confirmado", label: "Confirmados" },
  { key: "pendiente", label: "Pendientes" },
  { key: "rechazado", label: "No van" },
];

/** Color estable por persona (no revela a qué rama pertenece). */
function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BRANCH_COLORS[h % BRANCH_COLORS.length];
}

/** Todos los invitados del evento en lista, sin la red de quién invitó a quién. */
export default function PeopleList({ people, meId, hostName }: { people: Person[]; meId: string; hostName: string }) {
  const [filter, setFilter] = useState<Filter>("todos");
  const [q, setQ] = useState("");

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { todos: people.length, confirmado: 0, pendiente: 0, rechazado: 0 };
    for (const p of people) c[p.status]++;
    return c;
  }, [people]);

  const needle = q
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
  const shown = people.filter(
    (p) =>
      (filter === "todos" || p.status === filter) &&
      (!needle ||
        p.name
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .toLowerCase()
          .includes(needle)),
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
