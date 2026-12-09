import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { SESSION_COOKIE, cookieOptions } from "@/lib/session";

// Enlace personal: /i/ABC123 -> abre la invitación de esa persona
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const guest = await db().findGuest("code", code.trim().toUpperCase());
  if (!guest) return NextResponse.redirect(new URL("/entrar?e=enlace", req.url));

  const res = NextResponse.redirect(new URL("/", req.url));
  res.cookies.set(SESSION_COOKIE, `g:${guest.code}`, cookieOptions);
  return res;
}
