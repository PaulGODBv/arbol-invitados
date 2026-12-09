import { redirect } from "next/navigation";
import { db, descendantIds } from "@/lib/db";
import { getSession } from "@/lib/session";
import type { TreeGuest } from "@/lib/types";
import GuestView from "@/components/GuestView";
import { formatEventDate } from "@/lib/date";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/entrar");
  if (session.role === "admin") redirect("/admin");

  const me = session.guest;
  const [all, settings] = await Promise.all([db().listGuests(), db().getSettings()]);
  const mine = new Set(descendantIds(all, me.id));

  // El invitado solo ve su propia rama, y solo ve credenciales de a quienes invitó directamente.
  const tree: TreeGuest[] = all
    .filter((g) => mine.has(g.id))
    .map((g) => ({
      id: g.id,
      name: g.name,
      status: g.status,
      parent_id: g.id === me.id ? null : g.parent_id,
      created_at: g.created_at,
      ...(g.parent_id === me.id ? { username: g.username, code: g.code } : {}),
    }));

  const inviter = me.parent_id ? all.find((g) => g.id === me.parent_id)?.name : null;
  const directCount = all.filter((g) => g.parent_id === me.id).length;

  let inviteBlockedReason: string | null = null;
  if (!settings.allow_invites) inviteBlockedReason = "Por ahora el anfitrión cerró la opción de añadir invitados.";
  else if (settings.max_invites > 0 && directCount >= settings.max_invites)
    inviteBlockedReason = `Ya añadiste el máximo de ${settings.max_invites} invitados.`;

  // Lista de todos con su estado (pendiente / confirmado). Quien dijo que no va no aparece
  // (salvo uno mismo). Sin quién invitó a quién ni credenciales.
  const everyone = all
    .filter((g) => g.status !== "rechazado" || g.id === me.id)
    .map((g) => ({ id: g.id, name: g.name, status: g.status }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <GuestView
      everyone={everyone}
      eventWhen={settings.event_date ? formatEventDate(settings.event_date) : ""}
      myShare={settings.quota > 0 && me.status !== "rechazado" ? formatMoney(settings.quota, settings.currency) : ""}
      me={{ id: me.id, name: me.name, status: me.status, username: me.username }}
      inviterName={inviter ?? settings.host_name}
      settings={settings}
      tree={tree}
      inviteBlockedReason={inviteBlockedReason}
    />
  );
}
