"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  addBlocked,
  deleteGuest,
  logout,
  moveGuest,
  removeBlocked,
  renameGuest,
  saveSettings,
  setGuestStatus,
} from "@/app/actions";
import { blockedBy, type Blocked } from "@/lib/blocklist";
import { STATUS_LABEL, type Settings, type Status, type TreeGuest } from "@/lib/types";
import GuestTree, { HOST_ID } from "./GuestTree";
import { formatEventDate, isEventDate, joinEventDate, splitEventDate } from "@/lib/date";
import Avatar from "./Avatar";
import { colorMap } from "@/lib/graph";
import ShareBox from "./ShareBox";
import AddGuestForm from "./AddGuestForm";
import { formatMoney } from "@/lib/money";

type Props = { guests: TreeGuest[]; settings: Settings; blocked: Blocked[] };

function norm(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Recorrido en profundidad con nivel, para la lista y el CSV. */
function flatten(guests: TreeGuest[]) {
  const kids = new Map<string | null, TreeGuest[]>();
  for (const g of guests) kids.set(g.parent_id, [...(kids.get(g.parent_id) ?? []), g]);
  const out: { g: TreeGuest; depth: number }[] = [];
  const walk = (p: string | null, depth: number) => {
    for (const k of kids.get(p) ?? []) {
      out.push({ g: k, depth });
      walk(k.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

function subtreeIds(guests: TreeGuest[], id: string) {
  const out = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const g of guests)
      if (g.parent_id && out.has(g.parent_id) && !out.has(g.id)) {
        out.add(g.id);
        grew = true;
      }
  }
  return out;
}

export default function AdminView({ guests, settings, blocked }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [relayout, setRelayout] = useState(0);
  const [view, setView] = useState<"arbol" | "lista">("arbol");
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const [showBudget, setShowBudget] = useState(false);

  const byId = useMemo(() => new Map(guests.map((g) => [g.id, g])), [guests]);
  const colors = useMemo(() => colorMap(guests, true), [guests]);
  const selected = selectedId && selectedId !== HOST_ID ? byId.get(selectedId) ?? null : null;

  // Si el seleccionado se borró, cerrar el panel
  useEffect(() => {
    if (selectedId && selectedId !== HOST_ID && !byId.has(selectedId)) setSelectedId(null);
  }, [byId, selectedId]);

  const stats = useMemo(() => {
    const s = { total: guests.length, confirmado: 0, pendiente: 0, rechazado: 0 };
    for (const g of guests) s[g.status]++;
    return s;
  }, [guests]);

  const [recent, setRecent] = useState<string | null>(null);
  const hits = useMemo(() => {
    const q = norm(query.trim());
    const out = new Set<string>(recent ? [recent] : []);
    if (!q) return out;
    for (const g of guests) if (norm(g.name).includes(q) || g.username?.includes(q)) out.add(g.id);
    return out;
  }, [guests, query, recent]);

  /** Recién añadido: resaltarlo un momento sin cerrar el panel actual. */
  function flash(id: string) {
    setRecent(id);
    setTimeout(() => setRecent((r) => (r === id ? null : r)), 2500);
  }

  function goTo(id: string) {
    setView("arbol");
    setSelectedId(id);
    setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));
  }

  return (
    <div className="admin">
      <header className="topbar">
        <div className="topbar-title">
          <span className="eyebrow">Panel del anfitrión</span>
          <b>{settings.event_title}</b>
        </div>
        <div className="stats">
          <span className="stat">
            <b>{stats.total}</b> invitados
          </span>
          <span className="stat s-confirmado">
            <span className="dot" />
            <b>{stats.confirmado}</b> confirmados
          </span>
          <span className="stat s-pendiente">
            <span className="dot" />
            <b>{stats.pendiente}</b> pendientes
          </span>
          <span className="stat s-rechazado">
            <span className="dot" />
            <b>{stats.rechazado}</b> no van
          </span>
        </div>
        <div className="topbar-actions">
          <input
            className="input input-sm"
            placeholder="Buscar nombre…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && hits.size) goTo([...hits].find((h) => h !== recent) ?? [...hits][0]);
            }}
          />
          <div className="seg">
            <button className={view === "arbol" ? "on" : ""} onClick={() => setView("arbol")}>
              Árbol
            </button>
            <button className={view === "lista" ? "on" : ""} onClick={() => setView("lista")}>
              Lista
            </button>
          </div>
          {view === "arbol" && (
            <button className="btn btn-ghost btn-sm" onClick={() => setRelayout((n) => n + 1)}>
              Reorganizar
            </button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => setShowBudget(true)}>
            Presupuesto
            {settings.quota > 0 && <span className="count">{formatMoney(budget(stats, settings).total, settings.currency)}</span>}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowBlocked(true)}>
            Lista negra{blocked.length > 0 && <span className="count">{blocked.length}</span>}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowSettings(true)}>
            Ajustes
          </button>
          <form action={logout}>
            <button className="btn btn-link btn-sm">Salir</button>
          </form>
        </div>
      </header>

      <div className="admin-body">
        {view === "arbol" ? (
          <div className="admin-canvas">
            <GuestTree
              guests={guests}
              hostName={settings.host_name}
              rootCaption="Tú · anfitrión"
              relayout={relayout}
              selectedId={selectedId}
              onSelect={setSelectedId}
              focus={focus}
              hits={hits}
            />
            <div className="legend">
              <span className="legend-item s-confirmado">
                <span className="legend-dot" /> Confirmado
              </span>
              <span className="legend-item s-pendiente">
                <span className="legend-dot" /> Pendiente
              </span>
              <span className="legend-item s-rechazado">
                <span className="legend-dot" /> No asistirá
              </span>
              <span className="legend-note">Cada color es una rama · arrastra los nodos</span>
            </div>
            {guests.length === 0 && (
              <div className="canvas-hint">Haz clic en el círculo central para empezar tu lista de invitados.</div>
            )}
          </div>
        ) : (
          <GuestTable guests={guests} byId={byId} colors={colors} hostName={settings.host_name} onOpen={goTo} query={query} />
        )}

        {selectedId && (
          <aside className="panel">
            <button className="panel-close" onClick={() => setSelectedId(null)} aria-label="Cerrar">
              ×
            </button>
            {selectedId === HOST_ID ? (
              <HostPanel settings={settings} count={guests.filter((g) => !g.parent_id).length} onAdded={flash} />
            ) : selected ? (
              <GuestPanel
                key={selected.id}
                guest={selected}
                guests={guests}
                byId={byId}
                color={colors.get(selected.id) ?? "#a1a1a1"}
                settings={settings}
                onAdded={flash}
                onDeleted={() => setSelectedId(null)}
              />
            ) : null}
          </aside>
        )}
      </div>

      {showBudget && <BudgetModal settings={settings} stats={stats} onClose={() => setShowBudget(false)} />}
      {showSettings && <SettingsModal settings={settings} onClose={() => setShowSettings(false)} />}
      {showBlocked && (
        <BlockedModal
          blocked={blocked}
          guests={guests}
          onClose={() => setShowBlocked(false)}
          onOpenGuest={(id) => {
            setShowBlocked(false);
            goTo(id);
          }}
        />
      )}
    </div>
  );
}

/* ---------------- Paneles ---------------- */

function HostPanel({ settings, count, onAdded }: { settings: Settings; count: number; onAdded: (id: string) => void }) {
  const [name, setName] = useState(settings.host_name === "Anfitrión" ? "" : settings.host_name);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const clean = name.replace(/\s+/g, " ").trim();
  const changed = clean !== "" && clean !== settings.host_name;

  return (
    <div className="panel-inner">
      <div className="panel-head">
        <Avatar name={clean || settings.host_name} color="#fafafa" size={48} />
        <p className="eyebrow">Tú · superadmin</p>
      </div>
      <form
        className="rename"
        onSubmit={(e) => {
          e.preventDefault();
          if (!changed) return;
          setError(null);
          start(async () => {
            const r = await saveSettings({ host_name: clean });
            if (!r.ok) setError(r.error);
          });
        }}
      >
        <input
          className="input input-title"
          value={name}
          maxLength={60}
          placeholder="Escribe tu nombre"
          aria-label="Tu nombre"
          onChange={(e) => setName(e.target.value)}
        />
        {changed && (
          <button className="btn btn-primary btn-sm" disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </button>
        )}
      </form>
      {error && <p className="error small">{error}</p>}
      <p className="muted small">
        Así apareces en el centro del grafo y en cada invitación ("de parte de …"). {count} personas en tu lista
        inicial.
      </p>
      <h3>Añadir a mi lista</h3>
      <AddGuestForm parentId={null} onAdded={(g) => onAdded(g.id)} />
    </div>
  );
}

function GuestPanel({
  guest,
  guests,
  byId,
  color,
  settings,
  onAdded,
  onDeleted,
}: {
  guest: TreeGuest;
  guests: TreeGuest[];
  byId: Map<string, TreeGuest>;
  color: string;
  settings: Settings;
  onAdded: (id: string) => void;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(guest.name);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const branch = useMemo(() => subtreeIds(guests, guest.id), [guests, guest.id]);
  const parent = guest.parent_id ? byId.get(guest.parent_id) : null;
  const directKids = guests.filter((g) => g.parent_id === guest.id).length;

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Error");
      else after?.();
    });
  }

  return (
    <div className="panel-inner">
      <div className="panel-head">
        <Avatar name={guest.name} color={color} status={guest.status} size={48} />
        <p className="eyebrow">Invitado por {parent ? parent.name : `${settings.host_name} (tú)`}</p>
      </div>
      <form
        className="rename"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => renameGuest(guest.id, name));
        }}
      >
        <input className="input input-title" value={name} onChange={(e) => setName(e.target.value)} />
        {name.trim() !== guest.name && (
          <button className="btn btn-primary btn-sm" disabled={pending}>
            Guardar
          </button>
        )}
      </form>

      <div className="status-switch">
        {(["confirmado", "pendiente", "rechazado"] as Status[]).map((s) => (
          <button
            key={s}
            className={`chip s-${s}${guest.status === s ? " on" : ""}`}
            disabled={pending}
            onClick={() => run(() => setGuestStatus(guest.id, s))}
          >
            <span className="dot" /> {STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      <p className="muted small">
        {directKids} invitados directos · {branch.size - 1} en toda su rama
      </p>

      <h3>Su invitación</h3>
      <ShareBox name={guest.name} username={guest.username} code={guest.code} eventTitle={settings.event_title} />

      <h3>Añadir invitado de {guest.name.split(" ")[0]}</h3>
      <AddGuestForm parentId={guest.id} onAdded={(g) => onAdded(g.id)} />

      <h3>Mover rama</h3>
      <select
        className="input"
        value={guest.parent_id ?? HOST_ID}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.value;
          run(() => moveGuest(guest.id, v === HOST_ID ? null : v));
        }}
      >
        <option value={HOST_ID}>{settings.host_name} (tú)</option>
        {guests
          .filter((g) => !branch.has(g.id))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
      </select>

      {error && <p className="error small">{error}</p>}

      <button
        className="btn btn-link danger small delete"
        disabled={pending}
        onClick={() => {
          const extra = branch.size - 1;
          const msg = extra
            ? `¿Eliminar a ${guest.name} y a las ${extra} personas de su rama?`
            : `¿Eliminar a ${guest.name}?`;
          if (confirm(msg)) run(() => deleteGuest(guest.id), onDeleted);
        }}
      >
        Eliminar {branch.size > 1 ? "rama completa" : "invitado"}
      </button>
    </div>
  );
}

/* ---------------- Lista ---------------- */

function GuestTable({
  guests,
  byId,
  colors,
  hostName,
  onOpen,
  query,
}: {
  guests: TreeGuest[];
  byId: Map<string, TreeGuest>;
  colors: Map<string, string>;
  hostName: string;
  onOpen: (id: string) => void;
  query: string;
}) {
  const [filter, setFilter] = useState<Status | "todos">("todos");
  const rows = flatten(guests).filter(
    ({ g }) =>
      (filter === "todos" || g.status === filter) && (!query.trim() || norm(g.name).includes(norm(query.trim()))),
  );

  function downloadCsv() {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      ["Nombre", "Invitado por", "Nivel", "Estado", "Usuario", "Código"].join(","),
      ...flatten(guests).map(({ g, depth }) =>
        [
          esc(g.name),
          esc(g.parent_id ? byId.get(g.parent_id)?.name ?? "" : hostName),
          String(depth + 1),
          esc(STATUS_LABEL[g.status]),
          esc(g.username ?? ""),
          esc(g.code ?? ""),
        ].join(","),
      ),
    ];
    const blob = new Blob([String.fromCharCode(0xfeff) + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "invitados.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="table-wrap">
      <div className="table-tools">
        <div className="seg">
          {(["todos", "confirmado", "pendiente", "rechazado"] as const).map((f) => (
            <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
              {f === "todos" ? "Todos" : STATUS_LABEL[f]}
            </button>
          ))}
        </div>
        <button className="btn btn-ghost btn-sm" onClick={downloadCsv}>
          Descargar CSV
        </button>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Invitado por</th>
            <th>Estado</th>
            <th>Usuario</th>
            <th>Código</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ g, depth }) => (
            <tr key={g.id} onClick={() => onOpen(g.id)}>
              <td style={{ paddingLeft: 12 + depth * 22 }}>
                <span className="cell-person">
                  <Avatar name={g.name} color={colors.get(g.id) ?? "#a1a1a1"} status={g.status} size={26} />
                  {g.name}
                </span>
              </td>
              <td className="muted">{g.parent_id ? byId.get(g.parent_id)?.name : hostName}</td>
              <td>
                <span className={`status-pill s-${g.status}`}>
                  <span className="dot" /> {STATUS_LABEL[g.status]}
                </span>
              </td>
              <td className="mono small">{g.username}</td>
              <td className="mono small">{g.code}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="muted center">
                Nadie por aquí todavía.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- Ajustes ---------------- */

function SettingsModal({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const [s, setS] = useState(settings);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const field = (k: keyof Settings, label: string, ph = "") => (
    <label>
      <span className="label">{label}</span>
      <input
        className="input"
        value={String(s[k])}
        placeholder={ph}
        onChange={(e) => setS({ ...s, [k]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="modal-bg" onClick={onClose}>
      <form
        className="card modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveSettings(s);
            if (!r.ok) setError(r.error);
            else onClose();
          });
        }}
      >
        <h2>Ajustes de la invitación</h2>
        {field("event_title", "Nombre del evento", "Cumpleaños de …")}
        {field("host_name", "Tu nombre (anfitrión)")}
        <EventDateField value={s.event_date} onChange={(v) => setS({ ...s, event_date: v })} />
        {field("event_place", "Lugar", "Dirección o nombre del sitio")}
        <label>
          <span className="label">Mensaje de la invitación</span>
          <textarea
            className="input"
            rows={4}
            value={s.message}
            onChange={(e) => setS({ ...s, message: e.target.value })}
          />
        </label>
        <div className="row-2">
          <label>
            <span className="label">Máx. invitados por persona (0 = sin límite)</span>
            <input
              className="input"
              type="number"
              min={0}
              value={s.max_invites}
              onChange={(e) => setS({ ...s, max_invites: Number(e.target.value) })}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s.allow_invites}
              onChange={(e) => setS({ ...s, allow_invites: e.target.checked })}
            />
            <span>Los invitados pueden añadir a otros</span>
          </label>
        </div>
        {error && <p className="error small">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </div>
  );
}

function EventDateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { date, time } = splitEventDate(value);
  const legacy = value && !isEventDate(value) ? value : null;
  return (
    <div className="field">
      <span className="label">Fecha y hora</span>
      <div className="date-row">
        <input
          className="input"
          type="date"
          aria-label="Fecha"
          value={date}
          onChange={(e) => onChange(joinEventDate(e.target.value, time))}
          onClick={(e) => e.currentTarget.showPicker?.()}
        />
        <input
          className="input"
          type="time"
          aria-label="Hora"
          value={time}
          disabled={!date}
          onChange={(e) => onChange(joinEventDate(date, e.target.value))}
          onClick={(e) => e.currentTarget.showPicker?.()}
        />
        {value && (
          <button type="button" className="btn btn-link small" onClick={() => onChange("")}>
            Quitar
          </button>
        )}
      </div>
      {legacy ? (
        <span className="muted small">Ahora pone «{legacy}». Elige una fecha para reemplazarlo.</span>
      ) : date ? (
        <span className="muted small">Se verá así: {formatEventDate(value)}</span>
      ) : null}
    </div>
  );
}

/* ---------------- Lista negra ---------------- */

function BlockedModal({
  blocked,
  guests,
  onClose,
  onOpenGuest,
}: {
  blocked: Blocked[];
  guests: TreeGuest[];
  onClose: () => void;
  onOpenGuest: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Invitados que ya están dentro y coinciden con cada entrada
  const already = (b: Blocked) => guests.filter((g) => blockedBy(g.name, [b]));

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="card modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h2>Lista negra</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <p className="muted small">
          Nadie podrá añadir a estas personas ni cambiarle el nombre a alguien para colarlas. No importan las
          mayúsculas ni las tildes: <b>juan perez</b> bloquea a «Juan Pérez», «JUAN PÉREZ» y «Juan Carlos Pérez». Si
          pones una sola palabra, bloquea a todos los que la lleven.
        </p>
        <form
          className="rename"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const r = await addBlocked(name);
              if (!r.ok) setError(r.error);
              else setName("");
            });
          }}
        >
          <input
            className="input"
            placeholder="Nombre y apellido"
            aria-label="Nombre a bloquear"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn btn-primary" disabled={pending || !name.trim()}>
            Bloquear
          </button>
        </form>
        {error && <p className="error small">{error}</p>}

        {blocked.length === 0 ? (
          <p className="muted small">Todavía no hay nadie en la lista negra.</p>
        ) : (
          <ul className="blocked-list">
            {blocked.map((b) => {
              const inside = already(b);
              return (
                <li key={b.id}>
                  <div className="blocked-main">
                    <span className="blocked-name">{b.name}</span>
                    {inside.length > 0 && (
                      <span className="small blocked-warn">
                        Ya está invitado:{" "}
                        {inside.map((g, i) => (
                          <span key={g.id}>
                            {i > 0 && ", "}
                            <button type="button" className="btn-link" onClick={() => onOpenGuest(g.id)}>
                              {g.name}
                            </button>
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        const r = await removeBlocked(b.id);
                        if (!r.ok) setError(r.error);
                      })
                    }
                  >
                    Quitar
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------------- Presupuesto ---------------- */

type Stats = { total: number; confirmado: number; pendiente: number; rechazado: number };

/** Cuentan los confirmados y los pendientes (y tú, si quieres); los que no van, no. */
function budget(stats: Stats, s: Pick<Settings, "quota" | "quota_host">) {
  const host = s.quota_host ? 1 : 0;
  const people = stats.confirmado + stats.pendiente + host;
  const sure = stats.confirmado + host;
  return { people, sure, total: people * s.quota, sureTotal: sure * s.quota };
}

function BudgetModal({ settings, stats, onClose }: { settings: Settings; stats: Stats; onClose: () => void }) {
  const [quota, setQuota] = useState(settings.quota ? String(settings.quota) : "");
  const [currency, setCurrency] = useState(settings.currency);
  const [host, setHost] = useState(settings.quota_host);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const q = Number(quota.replace(",", ".")) || 0;
  const b = budget(stats, { quota: q, quota_host: host });
  const money = (n: number) => formatMoney(n, currency.trim());
  const changed = q !== settings.quota || currency.trim() !== settings.currency || host !== settings.quota_host;

  return (
    <div className="modal-bg" onClick={onClose}>
      <form
        className="card modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          start(async () => {
            const r = await saveSettings({ quota: q, currency: currency.trim(), quota_host: host });
            if (!r.ok) setError(r.error);
            else onClose();
          });
        }}
      >
        <div className="card-head">
          <h2>Presupuesto</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <p className="muted small">
          Cada persona pone la misma cuota. Cada invitado solo ve lo que le toca a él, nunca el total.
        </p>
        <div className="budget-inputs">
          <label>
            <span className="label">Cuota por persona</span>
            <input
              className="input"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              placeholder="0"
              value={quota}
              onChange={(e) => setQuota(e.target.value)}
            />
          </label>
          <label>
            <span className="label">Moneda</span>
            <input
              className="input"
              maxLength={6}
              placeholder="S/, $, €"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={host} onChange={(e) => setHost(e.target.checked)} />
          <span>Contarme a mí también</span>
        </label>

        <div className="budget-calc">
          <div className="budget-line">
            <span>
              {stats.confirmado} confirmados + {stats.pendiente} pendientes{host ? " + tú" : ""}
            </span>
            <b>{b.people} personas</b>
          </div>
          <div className="budget-line">
            <span>
              {b.people} × {money(q)}
            </span>
          </div>
          <div className="budget-total">
            <span>Total esperado</span>
            <b>{money(b.total)}</b>
          </div>
          <div className="budget-line s-confirmado">
            <span>
              <span className="dot" /> Ya confirmado ({b.sure} {b.sure === 1 ? "persona" : "personas"})
            </span>
            <b>{money(b.sureTotal)}</b>
          </div>
          {stats.rechazado > 0 && (
            <p className="muted small">
              {stats.rechazado} {stats.rechazado === 1 ? "persona no va" : "personas no van"} y no cuentan.
            </p>
          )}
        </div>

        {error && <p className="error small">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={pending || !changed}>
            {pending ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </div>
  );
}
