/**
 * La fecha del evento se guarda como "AAAA-MM-DD" o "AAAA-MM-DDTHH:mm" (hora local del evento,
 * sin zona horaria). Textos antiguos escritos a mano se muestran tal cual.
 */
const RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

export function isEventDate(v: string) {
  return RE.test(v);
}

export function splitEventDate(v: string): { date: string; time: string } {
  const m = RE.exec(v);
  if (!m) return { date: "", time: "" };
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] ? `${m[4]}:${m[5]}` : "" };
}

export function joinEventDate(date: string, time: string) {
  if (!date) return "";
  return time ? `${date}T${time}` : date;
}

/** "Sábado, 20 de diciembre de 2026 · 8:00 p. m." (usar en el servidor para no variar entre navegadores). */
export function formatEventDate(v: string) {
  const m = RE.exec(v);
  if (!m) return v;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0));
  const day = new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
  const out = day.charAt(0).toUpperCase() + day.slice(1);
  if (!m[4]) return out;
  const time = new Intl.DateTimeFormat("es", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" }).format(d);
  return `${out} · ${time}`;
}
