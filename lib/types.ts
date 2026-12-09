export type Status = "pendiente" | "confirmado" | "rechazado";

export type Guest = {
  id: string;
  name: string;
  username: string;
  code: string;
  parent_id: string | null;
  status: Status;
  created_at: string;
  responded_at: string | null;
};

export type NewGuest = Pick<Guest, "name" | "username" | "code" | "parent_id">;

export type Settings = {
  event_title: string;
  host_name: string;
  event_date: string;
  event_place: string;
  message: string;
  max_invites: number;
  allow_invites: boolean;
  /** Cuota que pone cada persona (0 = sin presupuesto). */
  quota: number;
  /** Símbolo de la moneda, p. ej. "S/", "$" o "€". */
  currency: string;
  /** Si el anfitrión también cuenta como una persona más en el presupuesto. */
  quota_host: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  event_title: "Mi evento",
  host_name: "Anfitrión",
  event_date: "",
  event_place: "",
  message: "",
  max_invites: 0,
  allow_invites: true,
  quota: 0,
  currency: "$",
  quota_host: true,
};

/** Lo que se envía al navegador para dibujar el árbol. */
export type TreeGuest = {
  id: string;
  name: string;
  status: Status;
  parent_id: string | null;
  created_at: string;
  username?: string;
  code?: string;
};

export const STATUS_LABEL: Record<Status, string> = {
  pendiente: "Pendiente",
  confirmado: "Confirmado",
  rechazado: "No asistirá",
};

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
