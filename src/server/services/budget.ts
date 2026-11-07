/** Next local calendar midnight, recalculating the timezone offset across DST. */
export function nextLocalMidnight(now: Date, timezone: string): Date {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const parts = (date: Date) => Object.fromEntries(formatter.formatToParts(date).map(p => [p.type, p.value]));
  const current = parts(now);
  const desired = Date.UTC(+current.year, +current.month - 1, +current.day + 1);
  let estimate = desired;
  for (let i = 0; i < 5; i++) {
    const p = parts(new Date(estimate));
    const observed = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    const correction = desired - observed;
    if (!correction) return new Date(estimate);
    estimate += correction;
  }
  throw new Error("Unable to determine local midnight");
}
