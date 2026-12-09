/** "S/ 1.250,50" — mismo resultado en servidor y navegador (locale fijo). */
export function formatMoney(amount: number, currency: string) {
  const n = new Intl.NumberFormat("es", {
    useGrouping: "always", // "es" no separa los miles con 4 cifras (1250); así sale 1.250
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return currency ? `${currency} ${n}` : n;
}
