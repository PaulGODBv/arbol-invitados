"use client";

import { useEffect, useState } from "react";

type Props = { name: string; username?: string; code?: string; eventTitle: string };

export default function ShareBox({ name, username, code, eventTitle }: Props) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<"" | "link" | "msg">("");
  useEffect(() => setOrigin(window.location.origin), []);

  if (!code || !username) return null;
  const link = `${origin}/i/${code}`;
  const message =
    `¡Hola ${name}! Estás invitado/a a ${eventTitle}.\n` +
    `Abre tu invitación aquí: ${link}\n` +
    `(Usuario: ${username} · Código: ${code})`;

  async function copy(what: "link" | "msg") {
    await navigator.clipboard.writeText(what === "link" ? link : message);
    setCopied(what);
    setTimeout(() => setCopied(""), 1800);
  }

  return (
    <div className="share">
      <div className="share-creds">
        <span>
          Usuario <b>{username}</b>
        </span>
        <span>
          Código <b className="mono">{code}</b>
        </span>
      </div>
      <div className="share-link mono">{link}</div>
      <div className="share-actions">
        <a
          className="btn btn-primary"
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
        >
          Enviar por WhatsApp
        </a>
        <button type="button" className="btn btn-secondary" onClick={() => copy("msg")}>
          {copied === "msg" ? "¡Copiado!" : "Copiar mensaje"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => copy("link")}>
          {copied === "link" ? "¡Copiado!" : "Copiar enlace"}
        </button>
      </div>
    </div>
  );
}
