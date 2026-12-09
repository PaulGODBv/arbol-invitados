import crypto from "crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import type { Guest } from "./types";

export const SESSION_COOKIE = "inv_session";

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 180, // 180 días
};

export type Session = { role: "admin" } | { role: "guest"; guest: Guest } | null;

function adminToken(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return null;
  return crypto.createHmac("sha256", pw).update("superadmin").digest("hex");
}

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function checkAdminPassword(pw: string) {
  const real = process.env.ADMIN_PASSWORD;
  return !!real && safeEqual(pw, real);
}

export async function getSession(): Promise<Session> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!value) return null;

  if (value.startsWith("admin:")) {
    const token = adminToken();
    return token && safeEqual(value.slice(6), token) ? { role: "admin" } : null;
  }
  if (value.startsWith("g:")) {
    const guest = await db().findGuest("code", value.slice(2));
    return guest ? { role: "guest", guest } : null;
  }
  return null;
}

export async function startAdminSession() {
  const token = adminToken();
  if (!token) throw new Error("ADMIN_PASSWORD no configurada");
  (await cookies()).set(SESSION_COOKIE, `admin:${token}`, cookieOptions);
}

export async function startGuestSession(code: string) {
  (await cookies()).set(SESSION_COOKIE, `g:${code}`, cookieOptions);
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
