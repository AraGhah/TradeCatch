import { hoursByTimes, type BusinessHours } from "./model";

/** "Mon to Fri 09:00 to 17:00; Sat 10:00 to 14:00", in the reader's language. */
export function describeHours(hours: BusinessHours, locale: string): string {
  const fr = locale === "fr";
  const to = fr ? "à" : "to";
  const weekday = new Intl.DateTimeFormat(fr ? "fr-CA" : "en-CA", {
    weekday: "short",
    timeZone: "UTC",
  });
  // 2023-01-01 is a Sunday.
  const name = (day: number) => weekday.format(new Date(Date.UTC(2023, 0, 1 + day)));
  return hoursByTimes(hours)
    .map(({ range, days }) => {
      // Monday first, runs of three or more shortened.
      const order = days.map((d) => (d + 6) % 7).sort((a, b) => a - b);
      const runs: number[][] = [];
      for (const d of order) {
        const last = runs.at(-1);
        if (last && last.at(-1) === d - 1) last.push(d);
        else runs.push([d]);
      }
      const label = runs
        .map((run) => {
          const names = run.map((d) => name((d + 1) % 7));
          return names.length > 2 ? `${names[0]} ${to} ${names.at(-1)}` : names.join(", ");
        })
        .join(", ");
      return range.start === range.end
        ? `${label} ${fr ? "24 h sur 24" : "24 hours"}`
        : `${label} ${range.start} ${to} ${range.end}`;
    })
    .join("; ");
}
