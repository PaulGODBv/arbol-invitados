"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, descendantIds, slugify, uniqueCode, uniqueUsername } from "@/lib/db";
import {
  checkAdminPassword,
  endSession,
  getSession,
  safeEqual,
  startAdminSession,
  startGuestSession,
} from "@/lib/session";
import type { ActionResult, Settings, Status, TreeGuest } from "@/lib/types";
import { blockedBy, nameKey, type Blocked } from "@/lib/blocklist";

function refresh() {
  revalidatePath("/", "layout");
}

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function cleanName(raw: unknown) {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!name) return null;
  return name.slice(0, 60);
}

/** Mensaje de rechazo si el nombre está en la lista negra (al admin se le dice por qué). */
async function blockedReason(name: string, role: "admin" | "guest") {
  const hit = blockedBy(name, await db().listBlocked());
  if (!hit) return null;
  return role === "admin" ? `«${hit.name}» está en tu lista negra.` : "No se puede añadir a esta persona.";
}

/* ---------------- Entrar / salir ---------------- */

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  const user = slugify(String(form.get("usuario") ?? ""));
  const secret = String(form.get("codigo") ?? "").trim();
  if (!user || !secret) return "Escribe tu usuario y tu código.";

  if (user === "admin") {
    if (!checkAdminPassword(secret)) return "Usuario o código incorrecto.";
    await startAdminSession();
    redirect("/admin");
  }

  const guest = await db().findGuest("username", user);
  if (!guest || !safeEqual(guest.code, secret.toUpperCase())) return "Usuario o código incorrecto.";
  await startGuestSession(guest.code);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/entrar");
}

/* ---------------- Invitado ---------------- */

export async function respond(status: Status): Promise<ActionResult> {
  const s = await getSession();
  if (s?.role !== "guest") return fail("Sesión no válida.");
  if (!["confirmado", "rechazado", "pendiente"].includes(status)) return fail("Estado no válido.");
  await db().updateGuest(s.guest.id, {
    status,
    responded_at: status === "pendiente" ? null : new Date().toISOString(),
  });
  refresh();
  return { ok: true, data: null };
}

/* ---------------- Árbol (invitado y admin) ---------------- */

export async function addGuest(parentId: string | null, rawName: string): Promise<ActionResult<TreeGuest>> {
  const s = await getSession();
  if (!s) return fail("Sesión no válida.");
  const name = cleanName(rawName);
  if (!name) return fail("Escribe un nombre.");
  const blocked = await blockedReason(name, s.role);
  if (blocked) return fail(blocked);

  if (s.role === "guest") {
    const settings = await db().getSettings();
    if (!settings.allow_invites) return fail("Por ahora no se pueden añadir invitados.");
    if (parentId !== s.guest.id) return fail("Solo puedes añadir invitados a tu nombre.");
    if (settings.max_invites > 0) {
      const mine = (await db().listGuests()).filter((g) => g.parent_id === s.guest.id).length;
      if (mine >= settings.max_invites) return fail(`Ya llegaste al máximo de ${settings.max_invites} invitados.`);
    }
  } else if (parentId && !(await db().findGuest("id", parentId))) {
    return fail("Esa persona ya no existe.");
  }

  const guest = await db().insertGuest({
    name,
    parent_id: parentId,
    username: await uniqueUsername(name),
    code: await uniqueCode(),
  });
  refresh();
  return {
    ok: true,
    data: {
      id: guest.id,
      name: guest.name,
      status: guest.status,
      parent_id: guest.parent_id,
      created_at: guest.created_at,
      username: guest.username,
      code: guest.code,
    },
  };
}

/** Admin: cualquiera. Invitado: solo a quien invitó directamente. */
async function canManage(targetId: string) {
  const s = await getSession();
  if (!s) return null;
  const target = await db().findGuest("id", targetId);
  if (!target) return null;
  if (s.role === "admin") return { session: s, target };
  if (target.parent_id === s.guest.id) return { session: s, target };
  return null;
}

export async function renameGuest(id: string, rawName: string): Promise<ActionResult> {
  const ctx = await canManage(id);
  if (!ctx) return fail("No tienes permiso.");
  const name = cleanName(rawName);
  if (!name) return fail("Escribe un nombre.");
  const blocked = await blockedReason(name, ctx.session.role);
  if (blocked) return fail(blocked);
  await db().updateGuest(id, { name });
  refresh();
  return { ok: true, data: null };
}

export async function deleteGuest(id: string): Promise<ActionResult> {
  const ctx = await canManage(id);
  if (!ctx) return fail("No tienes permiso.");
  if (ctx.session.role === "guest") {
    const hasChildren = (await db().listGuests()).some((g) => g.parent_id === id);
    if (hasChildren) return fail("Esta persona ya invitó a otros; pídele al anfitrión que lo gestione.");
  }
  await db().deleteGuest(id);
  refresh();
  return { ok: true, data: null };
}

/* ---------------- Solo admin ---------------- */

export async function setGuestStatus(id: string, status: Status): Promise<ActionResult> {
  const s = await getSession();
  if (s?.role !== "admin") return fail("Solo el anfitrión.");
  if (!["confirmado", "rechazado", "pendiente"].includes(status)) return fail("Estado no válido.");
  await db().updateGuest(id, {
    status,
    responded_at: status === "pendiente" ? null : new Date().toISOString(),
  });
  refresh();
  return { ok: true, data: null };
}

export async function moveGuest(id: string, newParentId: string | null): Promise<ActionResult> {
  const s = await getSession();
  if (s?.role !== "admin") return fail("Solo el anfitrión.");
  const all = await db().listGuests();
  if (newParentId && descendantIds(all, id).includes(newParentId)) {
    return fail("No puedes mover a alguien debajo de su propia rama.");
  }
  await db().updateGuest(id, { parent_id: newParentId });
  refresh();
  return { ok: true, data: null };
}

export async function saveSettings(patch: Partial<Settings>): Promise<ActionResult> {
  const s = await getSession();
  if (s?.role !== "admin") return fail("Solo el anfitrión.");
  const clean: Partial<Settings> = {};
  for (const k of ["event_title", "host_name", "event_date", "event_place", "message"] as const) {
    if (patch[k] !== undefined) clean[k] = String(patch[k]).slice(0, k === "message" ? 1000 : 120);
  }
  if (patch.max_invites !== undefined) clean.max_invites = Math.max(0, Math.floor(Number(patch.max_invites) || 0));
  if (patch.allow_invites !== undefined) clean.allow_invites = !!patch.allow_invites;
  if (patch.quota !== undefined) {
    const q = Math.round(Number(patch.quota) * 100) / 100;
    if (!Number.isFinite(q) || q < 0 || q > 9_999_999) return fail("La cuota no es válida.");
    clean.quota = q;
  }
  if (patch.currency !== undefined) clean.currency = String(patch.currency).trim().slice(0, 6);
  if (patch.quota_host !== undefined) clean.quota_host = !!patch.quota_host;
  await db().updateSettings(clean);
  refresh();
  return { ok: true, data: null };
}

/* ---------------- Lista negra (solo admin) ---------------- */

export async function addBlocked(rawName: string): Promise<ActionResult<Blocked>> {
  const s = await getSession();
  if (s?.role !== "admin") return fail("Solo el anfitrión.");
  const name = cleanName(rawName);
  const key = name ? nameKey(name) : "";
  if (!name || !key) return fail("Escribe un nombre.");
  const list = await db().listBlocked();
  if (list.some((b) => b.key === key)) return fail("Ese nombre ya está en la lista negra.");
  try {
    const row = await db().insertBlocked({ name, key });
    refresh();
    return { ok: true, data: row };
  } catch (e) {
    if ((e as { code?: string })?.code === "23505") return fail("Ese nombre ya está en la lista negra.");
    throw e;
  }
}

export async function removeBlocked(id: string): Promise<ActionResult> {
  const s = await getSession();
  if (s?.role !== "admin") return fail("Solo el anfitrión.");
  await db().deleteBlocked(id);
  refresh();
  return { ok: true, data: null };
}
