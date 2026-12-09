import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { DEFAULT_SETTINGS, type Guest, type NewGuest, type Settings } from "./types";
import type { Blocked } from "./blocklist";

type GuestField = "id" | "code" | "username";

interface Store {
  listGuests(): Promise<Guest[]>;
  findGuest(field: GuestField, value: string): Promise<Guest | null>;
  insertGuest(g: NewGuest): Promise<Guest>;
  updateGuest(id: string, patch: Partial<Guest>): Promise<void>;
  deleteGuest(id: string): Promise<void>;
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  listBlocked(): Promise<Blocked[]>;
  insertBlocked(b: { name: string; key: string }): Promise<Blocked>;
  deleteBlocked(id: string): Promise<void>;
}

/* ---------------- Postgres directo (Supabase vía integración de Vercel) ---------------- */

const SCHEMA = `
create table if not exists public.guests (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 60),
  username     text not null unique,
  code         text not null unique,
  parent_id    uuid references public.guests(id) on delete cascade,
  status       text not null default 'pendiente' check (status in ('pendiente', 'confirmado', 'rechazado')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz
);
create index if not exists guests_parent_idx on public.guests(parent_id);
create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  event_title   text not null default 'Mi evento',
  host_name     text not null default 'Anfitrión',
  event_date    text not null default '',
  event_place   text not null default '',
  message       text not null default '',
  max_invites   int  not null default 0,
  allow_invites boolean not null default true
);
alter table public.settings add column if not exists quota      numeric(12,2) not null default 0;
alter table public.settings add column if not exists currency   text not null default '$';
alter table public.settings add column if not exists quota_host boolean not null default true;
insert into public.settings (id) values (1) on conflict (id) do nothing;
create table if not exists public.blocked (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  key        text not null unique,
  created_at timestamptz not null default now()
);
alter table public.guests   enable row level security;
alter table public.settings enable row level security;
alter table public.blocked  enable row level security;
notify pgrst, 'reload schema';
`;

const GUEST_COLS = ["name", "username", "code", "parent_id", "status", "responded_at"] as const;
const SETTINGS_COLS = [
  "event_title",
  "host_name",
  "event_date",
  "event_place",
  "message",
  "max_invites",
  "allow_invites",
  "quota",
  "currency",
  "quota_host",
] as const;

function iso(v: unknown) {
  return v instanceof Date ? v.toISOString() : v == null ? null : String(v);
}

/** Fila de settings -> Settings (numeric llega como texto desde postgres.js). */
function toSettings(r: Record<string, unknown> | null | undefined): Settings {
  const { id: _id, ...rest } = (r ?? {}) as Partial<Settings> & { id?: number };
  const s = { ...DEFAULT_SETTINGS, ...rest };
  return { ...s, quota: Number(s.quota) || 0, max_invites: Number(s.max_invites) || 0 };
}

function toGuest(r: Record<string, unknown>): Guest {
  return {
    id: String(r.id),
    name: String(r.name),
    username: String(r.username),
    code: String(r.code),
    parent_id: r.parent_id ? String(r.parent_id) : null,
    status: r.status as Guest["status"],
    created_at: iso(r.created_at) ?? "",
    responded_at: iso(r.responded_at),
  };
}

/** Deja solo sslmode: los parámetros extra de Supabase (p. ej. supa=...) los rechaza el servidor. */
function cleanUrl(raw: string) {
  const u = new URL(raw);
  for (const k of [...u.searchParams.keys()]) if (k !== "sslmode") u.searchParams.delete(k);
  return u.toString();
}

class PgStore implements Store {
  private sql: postgres.Sql;
  private ready: Promise<unknown>;

  constructor(url: string) {
    // prepare:false porque el pooler de Supabase (puerto 6543) trabaja en modo transacción
    this.sql = postgres(cleanUrl(url), {
      prepare: false,
      max: 1,
      ssl: "require",
      connect_timeout: 10,
      idle_timeout: 5, // cerrar pronto: una conexión congelada por Vercel puede quedar muerta
      max_lifetime: 60,
      onnotice: () => {},
    });
    this.ready = this.sql.unsafe(SCHEMA).catch((e) => {
      this.ready = Promise.resolve(); // no bloquear para siempre; el error saldrá en la siguiente consulta
      throw e;
    });
  }

  async listGuests() {
    await this.ready;
    const rows = await this.sql`select * from public.guests order by created_at`;
    return rows.map(toGuest);
  }

  async findGuest(field: GuestField, value: string) {
    await this.ready;
    const rows = await this.sql`select * from public.guests where ${this.sql(field)} = ${value} limit 1`;
    return rows[0] ? toGuest(rows[0]) : null;
  }

  async insertGuest(g: NewGuest) {
    await this.ready;
    const rows = await this.sql`
      insert into public.guests (name, username, code, parent_id)
      values (${g.name}, ${g.username}, ${g.code}, ${g.parent_id})
      returning *`;
    return toGuest(rows[0]);
  }

  async updateGuest(id: string, patch: Partial<Guest>) {
    await this.ready;
    const cols = GUEST_COLS.filter((c) => patch[c] !== undefined);
    if (!cols.length) return;
    await this.sql`update public.guests set ${this.sql(patch as Record<string, unknown>, cols)} where id = ${id}`;
  }

  async deleteGuest(id: string) {
    await this.ready;
    await this.sql`delete from public.guests where id = ${id}`; // on delete cascade borra la rama
  }

  async getSettings() {
    await this.ready;
    const rows = await this.sql`select * from public.settings where id = 1`;
    return toSettings(rows[0]);
  }

  async updateSettings(patch: Partial<Settings>) {
    await this.ready;
    const cols = SETTINGS_COLS.filter((c) => patch[c] !== undefined);
    if (!cols.length) return;
    await this.sql`update public.settings set ${this.sql(patch as Record<string, unknown>, cols)} where id = 1`;
  }

  async listBlocked() {
    await this.ready;
    const rows = await this.sql`select * from public.blocked order by created_at`;
    return rows.map((r) => ({ id: String(r.id), name: String(r.name), key: String(r.key), created_at: iso(r.created_at) ?? "" }));
  }

  async insertBlocked(b: { name: string; key: string }) {
    await this.ready;
    const [r] = await this.sql`insert into public.blocked (name, key) values (${b.name}, ${b.key}) returning *`;
    return { id: String(r.id), name: String(r.name), key: String(r.key), created_at: iso(r.created_at) ?? "" };
  }

  async deleteBlocked(id: string) {
    await this.ready;
    await this.sql`delete from public.blocked where id = ${id}`;
  }
}

/* ---------------- Supabase con clave secreta (alternativa) ---------------- */

/** Crea las tablas con una conexión Postgres de un solo uso (si hay POSTGRES_URL). */
async function createSchema(pgUrl: string) {
  const sql = postgres(cleanUrl(pgUrl), { prepare: false, max: 1, ssl: "require", connect_timeout: 10, onnotice: () => {} });
  try {
    await sql.unsafe(SCHEMA);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Falta una tabla o una columna nueva: hay que (re)aplicar el esquema. */
function missingTable(e: unknown) {
  const code = (e as { code?: string })?.code;
  return code === "PGRST205" || code === "42P01" || code === "PGRST204" || code === "42703";
}

class SupabaseStore implements Store {
  private bootstrapped = false;
  constructor(private sb: SupabaseClient, private pgUrl?: string) {}

  /** Ejecuta la consulta; si las tablas aún no existen, las crea una vez y reintenta. */
  private async run<T>(q: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
    let { data, error } = await q();
    if (error && missingTable(error) && this.pgUrl && !this.bootstrapped) {
      this.bootstrapped = true;
      await createSchema(this.pgUrl);
      // La API tarda un momento en ver las tablas nuevas
      for (let i = 0; i < 6; i++) {
        ({ data, error } = await q());
        if (!error || !missingTable(error)) break;
        await new Promise((r) => setTimeout(r, 700));
      }
    }
    if (error) throw error;
    return data as T;
  }

  listGuests() {
    return this.run<Guest[]>(() => this.sb.from("guests").select("*").order("created_at"));
  }

  async findGuest(field: GuestField, value: string) {
    const g = await this.run<Guest | null>(() => this.sb.from("guests").select("*").eq(field, value).maybeSingle());
    return g ?? null;
  }

  insertGuest(g: NewGuest) {
    return this.run<Guest>(() => this.sb.from("guests").insert(g).select().single());
  }

  async updateGuest(id: string, patch: Partial<Guest>) {
    await this.run(() => this.sb.from("guests").update(patch).eq("id", id));
  }

  async deleteGuest(id: string) {
    // on delete cascade borra toda la rama
    await this.run(() => this.sb.from("guests").delete().eq("id", id));
  }

  async getSettings() {
    const get = () => this.sb.from("settings").select("*").eq("id", 1).maybeSingle();
    let data = await this.run<Record<string, unknown> | null>(get);
    // Base creada antes de que existieran columnas nuevas: select * no falla, solo no las trae.
    if (data && SETTINGS_COLS.some((c) => !(c in data!)) && this.pgUrl && !this.bootstrapped) {
      this.bootstrapped = true;
      try {
        await createSchema(this.pgUrl);
        for (let i = 0; i < 6; i++) {
          data = await this.run<Record<string, unknown> | null>(get);
          const row = data;
          if (!row || SETTINGS_COLS.every((c) => c in row)) break;
          await new Promise((r) => setTimeout(r, 700));
        }
      } catch (e) {
        console.error("No se pudo actualizar el esquema:", e); // la invitación sigue funcionando
      }
    }
    return toSettings(data);
  }

  async updateSettings(patch: Partial<Settings>) {
    await this.run(() => this.sb.from("settings").upsert({ id: 1, ...patch }));
  }

  listBlocked() {
    return this.run<Blocked[]>(() => this.sb.from("blocked").select("*").order("created_at"));
  }

  insertBlocked(b: { name: string; key: string }) {
    return this.run<Blocked>(() => this.sb.from("blocked").insert(b).select().single());
  }

  async deleteBlocked(id: string) {
    await this.run(() => this.sb.from("blocked").delete().eq("id", id));
  }
}

/* ---------------- Archivo local (solo para probar sin Supabase) ---------------- */

type FileData = { guests: Guest[]; settings: Settings; blocked: Blocked[] };

class FileStore implements Store {
  private file = path.join(process.cwd(), ".data", "db.json");

  private async read(): Promise<FileData> {
    try {
      const raw = JSON.parse(await fs.readFile(this.file, "utf8")) as FileData;
      return { guests: raw.guests ?? [], settings: toSettings(raw.settings), blocked: raw.blocked ?? [] };
    } catch {
      return { guests: [], settings: { ...DEFAULT_SETTINGS }, blocked: [] };
    }
  }

  private async write(d: FileData) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    await fs.writeFile(this.file, JSON.stringify(d, null, 2));
  }

  async listGuests() {
    return (await this.read()).guests;
  }

  async findGuest(field: GuestField, value: string) {
    return (await this.read()).guests.find((g) => g[field] === value) ?? null;
  }

  async insertGuest(g: NewGuest) {
    const d = await this.read();
    const guest: Guest = {
      ...g,
      id: crypto.randomUUID(),
      status: "pendiente",
      created_at: new Date().toISOString(),
      responded_at: null,
    };
    d.guests.push(guest);
    await this.write(d);
    return guest;
  }

  async updateGuest(id: string, patch: Partial<Guest>) {
    const d = await this.read();
    d.guests = d.guests.map((g) => (g.id === id ? { ...g, ...patch, id: g.id } : g));
    await this.write(d);
  }

  async deleteGuest(id: string) {
    const d = await this.read();
    const doomed = new Set(descendantIds(d.guests, id));
    d.guests = d.guests.filter((g) => !doomed.has(g.id));
    await this.write(d);
  }

  async getSettings() {
    return (await this.read()).settings;
  }

  async updateSettings(patch: Partial<Settings>) {
    const d = await this.read();
    d.settings = { ...d.settings, ...patch };
    await this.write(d);
  }

  async listBlocked() {
    return (await this.read()).blocked;
  }

  async insertBlocked(b: { name: string; key: string }) {
    const d = await this.read();
    if (d.blocked.some((x) => x.key === b.key)) throw Object.assign(new Error("duplicado"), { code: "23505" });
    const row: Blocked = { ...b, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    d.blocked.push(row);
    await this.write(d);
    return row;
  }

  async deleteBlocked(id: string) {
    const d = await this.read();
    d.blocked = d.blocked.filter((x) => x.id !== id);
    await this.write(d);
  }
}

/* ---------------- Selección ---------------- */

let store: Store | null = null;

export function db(): Store {
  if (store) return store;
  const pgUrl = process.env.POSTGRES_URL;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Primero la API HTTP de Supabase: no deja conexiones abiertas, así que no se cuelga
  // cuando Vercel congela la función entre peticiones. Postgres directo queda de respaldo.
  if (url && key) {
    store = new SupabaseStore(
      createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
      pgUrl,
    );
  } else if (pgUrl) {
    store = new PgStore(pgUrl);
  } else {
    if (process.env.VERCEL) {
      throw new Error("Falta la base de datos: conecta Supabase al proyecto en Vercel (POSTGRES_URL).");
    }
    store = new FileStore();
  }
  return store;
}

/** El propio id y el de todos sus descendientes. */
export function descendantIds(guests: Pick<Guest, "id" | "parent_id">[], rootId: string): string[] {
  const children = new Map<string, string[]>();
  for (const g of guests) {
    if (!g.parent_id) continue;
    const list = children.get(g.parent_id) ?? [];
    list.push(g.id);
    children.set(g.parent_id, list);
  }
  const out: string[] = [];
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    out.push(id);
    stack.push(...(children.get(id) ?? []));
  }
  return out;
}

/* ---------------- Usuarios y códigos ---------------- */

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin 0/O, 1/I/L

export function randomCode(len = 6) {
  const bytes = crypto.randomBytes(len);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

export async function uniqueUsername(name: string) {
  const base = slugify(name).slice(0, 24) || "invitado";
  let candidate = base === "admin" ? "admin2" : base;
  for (let n = 2; await db().findGuest("username", candidate); n++) {
    candidate = `${base}${n}`;
  }
  return candidate;
}

export async function uniqueCode() {
  let code = randomCode();
  while (await db().findGuest("code", code)) code = randomCode();
  return code;
}
