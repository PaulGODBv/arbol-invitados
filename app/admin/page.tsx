import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import type { TreeGuest } from "@/lib/types";
import AdminView from "@/components/AdminView";

export const dynamic = "force-dynamic";

export default async function Admin() {
  const session = await getSession();
  if (session?.role !== "admin") redirect("/entrar");

  const [all, settings, blocked] = await Promise.all([db().listGuests(), db().getSettings(), db().listBlocked()]);
  const guests: TreeGuest[] = all.map((g) => ({
    id: g.id,
    name: g.name,
    status: g.status,
    parent_id: g.parent_id,
    created_at: g.created_at,
    username: g.username,
    code: g.code,
  }));

  return <AdminView guests={guests} settings={settings} blocked={blocked} />;
}
