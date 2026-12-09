/**
 * Lista negra: nombres que nadie puede añadir como invitado.
 * La comparación ignora mayúsculas, tildes (á, é, ñ, ü…) y signos, y va por palabras:
 * "juan perez" bloquea "Juan Pérez", "JUAN  pérez" y "Juan Carlos Pérez", pero no "Juana Pérez".
 */

export type Blocked = { id: string; name: string; key: string; created_at: string };

export function nameKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Devuelve la entrada de la lista negra que bloquea este nombre, o null. */
export function blockedBy<T extends { key: string }>(name: string, list: T[]): T | null {
  const words = new Set(nameKey(name).split(" ").filter(Boolean));
  if (!words.size) return null;
  for (const b of list) {
    const need = b.key.split(" ").filter(Boolean);
    if (need.length && need.every((w) => words.has(w))) return b;
  }
  return null;
}
