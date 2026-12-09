"use client";

import { useState } from "react";
import { BRANCH_COLORS, ROOT_COLOR } from "@/lib/graph";
import Avatar from "./Avatar";

type Person = { id: string; name: string };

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

/** Todos los invitados del evento, solo con su nombre: sin estados ni quién invitó a quién. */
export default function PeopleList({ people, meId, hostName }: { people: Person[]; meId: string; hostName: string }) {
  const [q, setQ] = useState("");
  const needle = fold(q);
  const shown = needle ? people.filter((p) => fold(p.name).includes(needle)) : people;

  return (
    <section className="panel-card">
      <div className="card-head">
        <h2>Lista de invitados</h2>
        <span className="muted small">
          {people.length} {people.length === 1 ? "persona" : "personas"}
        </span>
      </div>

      {people.length > 8 && (
        <div className="people-tools">
          <input
            className="input"
            type="search"
            placeholder="Buscar nombre…"
            aria-label="Buscar invitado"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      )}

      <ul className="people-list">
        {!needle && (
          <li>
            <Avatar name={hostName} color={ROOT_COLOR} size={32} />
            <span className="people-name">{hostName}</span>
            <span className="muted small">Anfitrión</span>
          </li>
        )}
        {shown.map((p) => (
          <li key={p.id} className={p.id === meId ? "me" : ""}>
            <Avatar name={p.name} color={colorFor(p.id)} status="confirmado" size={32} />
            <span className="people-name">
              {p.name}
              {p.id === meId && <span className="muted small"> (tú)</span>}
            </span>
          </li>
        ))}
        {shown.length === 0 && <li className="muted small">Nadie con ese nombre.</li>}
      </ul>
    </section>
  );
}
