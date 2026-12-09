"use client";

import { useMemo, useState, useTransition } from "react";
import { deleteGuest, logout, respond } from "@/app/actions";
import { STATUS_LABEL, type Settings, type Status, type TreeGuest } from "@/lib/types";
import { colorMap } from "@/lib/graph";
import GuestTree from "./GuestTree";
import ShareBox from "./ShareBox";
import AddGuestForm from "./AddGuestForm";
import Avatar, { AvatarStack } from "./Avatar";
import Lattice from "./Lattice";
import PeopleList from "./PeopleList";

type Props = {
  me: { id: string; name: string; status: Status; username: string };
  inviterName: string;
  settings: Settings;
  tree: TreeGuest[];
  inviteBlockedReason: string | null;
  everyone: { id: string; name: string; status: Status }[];
  eventWhen: string;
  /** Lo que le toca poner a este invitado ("" si no hay cuota). */
  myShare: string;
};

export default function GuestView({ me, inviterName, settings, tree, inviteBlockedReason, everyone, eventWhen, myShare }: Props) {
  const [pending, start] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const colors = useMemo(() => colorMap(tree, false), [tree]);
  const children = tree.filter((g) => g.parent_id === me.id);
  const hasKids = new Set(tree.map((g) => g.parent_id));
  const branch = tree
    .filter((g) => g.id !== me.id)
    .map((g) => ({ id: g.id, name: g.name, status: g.status, color: colors.get(g.id) ?? "#a1a1a1" }));

  function setStatus(s: Status) {
    setError(null);
    start(async () => {
      const r = await respond(s);
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <main className="invite">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">De parte de {inviterName}</p>
          <h1 className="display">{settings.event_title}</h1>
          <p className="lead">
            Hola, <b>{me.name}</b>. {settings.message ? "" : "Estás invitado/a."}
          </p>
          {settings.message && <p className="message">{settings.message}</p>}
          {(eventWhen || settings.event_place || myShare) && (
            <dl className="facts">
              {eventWhen && (
                <div>
                  <dt>Cuándo</dt>
                  <dd>{eventWhen}</dd>
                </div>
              )}
              {settings.event_place && (
                <div>
                  <dt>Dónde</dt>
                  <dd>{settings.event_place}</dd>
                </div>
              )}
              {myShare && (
                <div>
                  <dt>Tu aporte</dt>
                  <dd>{myShare}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
        <Lattice className="hero-art" />
      </section>

      <section className="panel-card">
        <div className="card-head">
          <h2>¿Vienes?</h2>
          <span className={`status-pill s-${me.status}`}>
            <span className="dot" /> {me.status === "pendiente" ? "Sin responder" : STATUS_LABEL[me.status]}
          </span>
        </div>
        <div className="rsvp">
          <button
            className={`btn ${me.status === "confirmado" ? "btn-primary" : "btn-secondary"}`}
            disabled={pending}
            onClick={() => setStatus("confirmado")}
          >
            Sí, confirmo asistencia
          </button>
          <button
            className={`btn ${me.status === "rechazado" ? "btn-primary" : "btn-secondary"}`}
            disabled={pending}
            onClick={() => setStatus("rechazado")}
          >
            No podré ir
          </button>
        </div>
        {error && <p className="error small">{error}</p>}
      </section>

      <section className="panel-card">
        <div className="card-head">
          <h2>Tu red de invitados</h2>
          {branch.length > 0 && <AvatarStack people={branch} />}
        </div>
        <p className="muted">
          Cada persona que añadas recibe su propia invitación y puede invitar a otros, abriendo una nueva rama desde
          ti. Si no invitas a nadie, no pasa nada.
        </p>
        <AddGuestForm parentId={me.id} disabledReason={inviteBlockedReason} onAdded={(g) => setOpenId(g.id)} />

        <div className="graph-frame">
          <GuestTree guests={tree} rootCaption="Tú" />
        </div>

        {children.length > 0 && (
          <ul className="child-list">
            {children.map((c) => (
              <li key={c.id} className={openId === c.id ? "open" : ""}>
                <button className="child-head" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                  <Avatar name={c.name} color={colors.get(c.id) ?? "#a1a1a1"} status={c.status} size={32} />
                  <span className="child-name">{c.name}</span>
                  <span className={`status-pill s-${c.status}`}>
                    <span className="dot" /> {STATUS_LABEL[c.status]}
                  </span>
                  <span className="chev" aria-hidden>
                    {openId === c.id ? "−" : "+"}
                  </span>
                </button>
                {openId === c.id && (
                  <div className="child-body">
                    <ShareBox name={c.name} username={c.username} code={c.code} eventTitle={settings.event_title} />
                    {!hasKids.has(c.id) && (
                      <button
                        className="btn btn-link small"
                        disabled={pending}
                        onClick={() => {
                          if (!confirm(`¿Quitar a ${c.name} de tus invitados?`)) return;
                          start(async () => {
                            const r = await deleteGuest(c.id);
                            if (!r.ok) setError(r.error);
                          });
                        }}
                      >
                        Quitar invitado
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <PeopleList people={everyone} meId={me.id} hostName={settings.host_name} />

      <footer className="foot">
        <span className="muted small">
          Tu usuario: <b>{me.username}</b>
        </span>
        <form action={logout}>
          <button className="btn btn-link small">Salir →</button>
        </form>
      </footer>
    </main>
  );
}
