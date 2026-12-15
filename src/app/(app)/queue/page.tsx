import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { loadQueue } from "@/lib/queue";

export const dynamic = "force-dynamic";

const DOT: Record<number, string> = { 1: "bg-red-500", 2: "bg-amber-500", 3: "bg-slate-400" };

function ago(d: Date) {
  const h = Math.round((Date.now() - d.getTime()) / 3_600_000);
  if (h < 0) return `in ${Math.round(-h / 24)} days`;
  if (h < 1) return "just now";
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export default async function QueuePage() {
  const { items, journeys } = await loadQueue();
  const now = items.filter((i) => i.urgency === 1).length;

  return (
    <>
      <PageHeader
        title="Needs you"
        description={items.length ? `${now} need your OK now · ${items.length} items in all` : "You're all caught up"}
      />
      <div className="flex-1 space-y-8 px-6 py-6 md:px-8">
        <section>
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Nothing is waiting on you. New letters, plans and late reports show up here.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {items.map((it, i) => (
                <li key={i}>
                  <Link href={`/clients/${it.clientId}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-slate-50">
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[it.urgency]}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900">
                        {it.clientName} <span className="font-normal text-slate-500">· {it.title}</span>
                      </span>
                      <span className="block text-xs text-slate-500">{it.detail}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">{ago(it.since)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Every active client journey ({journeys.length})</h2>
          <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Client</th>
                  <th className="px-4 py-2.5">Where they are</th>
                  <th className="px-4 py-2.5">Goal</th>
                  <th className="px-4 py-2.5">Round</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {journeys.map((j) => (
                  <tr key={j.clientId} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5">
                      <Link href={`/clients/${j.clientId}`} className="font-medium text-slate-900 hover:text-indigo-600">
                        {j.clientName}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{j.stage}</td>
                    <td className="px-4 py-2.5 text-slate-600">{j.goal ?? "—"}</td>
                    <td className="px-4 py-2.5 text-slate-600">{j.round}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
