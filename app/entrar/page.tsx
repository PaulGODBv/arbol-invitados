import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import LoginForm from "@/components/LoginForm";
import Lattice from "@/components/Lattice";

export const dynamic = "force-dynamic";

export default async function Entrar({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const session = await getSession();
  if (session) redirect(session.role === "admin" ? "/admin" : "/");
  const { e } = await searchParams;
  const settings = await db().getSettings();

  return (
    <main className="login-wrap">
      <Lattice className="login-art" />
      <section className="panel-card login">
        <p className="eyebrow">Invitación</p>
        <h1 className="section-title">{settings.event_title}</h1>
        <p className="muted">Entra con el usuario y el código que te enviaron.</p>
        {e === "enlace" && <p className="error small">Ese enlace no es válido o ya no existe.</p>}
        <LoginForm />
      </section>
    </main>
  );
}
