"use client";

import { useState, useTransition } from "react";
import { addGuest } from "@/app/actions";
import type { TreeGuest } from "@/lib/types";

type Props = {
  parentId: string | null;
  label?: string;
  onAdded?: (g: TreeGuest) => void;
  disabledReason?: string | null;
};

export default function AddGuestForm({ parentId, label = "Añadir invitado", onAdded, disabledReason }: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (disabledReason) return <p className="muted small">{disabledReason}</p>;

  return (
    <form
      className="add-form"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await addGuest(parentId, name);
          if (!res.ok) return setError(res.error);
          setName("");
          onAdded?.(res.data);
        });
      }}
    >
      <div className="add-row">
        <input
          className="input"
          placeholder="Nombre y apellido"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          disabled={pending}
        />
        <button className="btn btn-primary" disabled={pending || !name.trim()}>
          {pending ? "Añadiendo…" : label}
        </button>
      </div>
      {error && <p className="error small">{error}</p>}
    </form>
  );
}
