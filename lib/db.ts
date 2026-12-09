import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { DEFAULT_SETTINGS, type Guest, type NewGuest, type Settings } from "./types";

type GuestField = "id" | "code" | "username";

interface Store {
  listGuests(): Promise<Guest[]>;
  findGuest(field: GuestField, value: string): Promise<Guest | null>;
  insertGuest(g: NewGuest): Promise<Guest>;
  updateGuest(id: string, patch: Partial<Guest>): Promise<void>;
  deleteGuest(id: string): Promise<void>;
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
}

/* ---------------- Supabase (producción) ---------------- */

class SupabaseStore implements Store {
  constructor(private sb: SupabaseClient) {}

  async listGuests() {
    const { data, error } = await this.sb.from("guests").select("*").order("created_at");
    if (error) throw error;
    return data as Guest[];
  }

  async findGuest(field: GuestField, value: string) {
    const { data, error } = await this.sb.from("guests").select("*").eq(field, value).maybeSingle();
    if (error) throw error;
    return (data as Guest) ?? null;
  }

  async insertGuest(g: NewGuest) {
    const { data, error } = await this.sb.from("guests").insert(g).select().single();
    if (error) throw error;
    return data as Guest;
  }

  async updateGuest(id: string, patch: Partial<Guest>) {
    const { error } = await this.sb.from("guests").update(patch).eq("id", id);
    if (error) throw error;
  }

  async deleteGuest(id: string) {
    // on delete cascade borra toda la rama
    const { error } = await this.sb.from("guests").delete().eq("id", id);
    if (error) throw error;
  }

  async getSettings() {
    const { data, error } = await this.sb.from("settings").select("*").eq("id", 1).maybeSingle();
    if (error) throw error;
    const { id: _id, ...rest } = (data ?? {}) as Settings & { id?: number };
    return { ...DEFAULT_SETTINGS, ...rest };
  }

  async updateSettings(patch: Partial<Settings>) {
    const { error } = await this.sb.from("settings").upsert({ id: 1, ...patch });
    if (error) throw error;
  }
}

/* ---------------- Archivo local (solo para probar sin Supabase) ---------------- */

type FileData = { guests: Guest[]; settings: Settings };

class FileStore implements Store {
  private file = path.join(process.cwd(), ".data", "db.json");

  private async read(): Promise<FileData> {
    try {
      const raw = JSON.parse(await fs.readFile(this.file, "utf8")) as FileData;
      return { guests: raw.guests ?? [], settings: { ...DEFAULT_SETTINGS, ...raw.settings } };
    } catch {
      return { guests: [], settings: { ...DEFAULT_SETTINGS } };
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
}

/* ---------------- Selección ---------------- */

let store: Store | null = null;

export function db(): Store {
  if (store) return store;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    store = new SupabaseStore(
      createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    );
  } else {
    if (process.env.VERCEL) {
      throw new Error("Faltan SUPABASE_URL y SUPABASE_SECRET_KEY en las variables de entorno de Vercel.");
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
