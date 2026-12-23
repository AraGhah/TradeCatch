import { Tile } from "./console/ui";

export function StatGrid({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <Tile key={item.label} label={item.label} value={item.value} />
      ))}
    </div>
  );
}

const height = (value: number, max: number) => ({ height: `${(value / max) * 100}%` });

/** Sign-ups against cancellations by month. The bars are for the eyes; the table holds the same numbers for screen readers. */
export function MonthChart({
  rows,
  monthLabel,
  signupsLabel,
  cancellationsLabel,
}: {
  rows: { month: string; signups: number; cancellations: number }[];
  monthLabel: string;
  signupsLabel: string;
  cancellationsLabel: string;
}) {
  const max = Math.max(1, ...rows.flatMap((row) => [row.signups, row.cancellations]));
  return (
    <figure className="flex flex-col gap-4">
      <figcaption className="flex flex-wrap gap-4 text-sm text-navy/80">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-navy" />
          {signupsLabel}
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-orange" />
          {cancellationsLabel}
        </span>
      </figcaption>
      <div aria-hidden="true" className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-6">
        {rows.map((row) => (
          <div key={row.month}>
            <div className="flex h-28 items-end gap-1 border-b border-navy/15">
              <div className="w-4 rounded-t-sm bg-navy" style={height(row.signups, max)} />
              <div className="w-4 rounded-t-sm bg-orange" style={height(row.cancellations, max)} />
            </div>
            <p className="mt-1.5 text-xs font-medium text-navy">
              {row.signups} / {row.cancellations}
            </p>
            <p className="text-xs text-navy/70">{row.month}</p>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <thead>
          <tr>
            <th scope="col">{monthLabel}</th>
            <th scope="col">{signupsLabel}</th>
            <th scope="col">{cancellationsLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.month}>
              <th scope="row">{row.month}</th>
              <td>{row.signups}</td>
              <td>{row.cancellations}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
