/**
 * Ключ дня по ЛОКАЛЬНОЙ дате (YYYY-MM-DD).
 * Важно: не использовать toISOString() — он возвращает UTC-дату, из-за чего
 * «сегодня» съезжает на Previous день для пользователей не в UTC.
 */
export function dayKey(d: Date | number): string {
  const x = typeof d === 'number' ? new Date(d) : d;
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const dd = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

/** Дата `days` дней назад/вперёд (по локальным календарным дням). */
export function shiftDays(base: Date, days: number): Date {
  const x = new Date(base);
  x.setDate(x.getDate() + days);
  return x;
}
