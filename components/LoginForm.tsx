"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";

export default function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="login-form">
      <label>
        <span className="label">Usuario</span>
        <input className="input" name="usuario" autoComplete="username" autoCapitalize="none" required />
      </label>
      <label>
        <span className="label">Código</span>
        <input className="input mono" name="codigo" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="error small">{error}</p>}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Entrando…" : "Abrir mi invitación"}
      </button>
    </form>
  );
}
