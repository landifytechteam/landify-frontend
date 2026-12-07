import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, LoadingState, PageHeader, Panel } from "../../components/dashboard/ui";
import { SearchInput, Select } from "../../components/dashboard/controls";
import { Pagination } from "../../components/dashboard/DataTable";
import { StateBadge } from "../../components/ui/StateBadge";
import { DOCUMENT_STATES } from "../../data/statuses";
import { fullDate } from "../../utils/format";
import { DOC_CATEGORIES, fileLine } from "../../components/client/documentInfo";

const PAGE_SIZE = 6;
/** /clients/documents: the document library (GET /client/documents), with a preview of the selected one. */
export default function DocumentsPage() {
  const { data, error, reload } = useRequest(clientApi.getDocuments, {});
  const [tab, setTab] = useState("");
  const [search, setSearch] = useState("");
  const [property, setProperty] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const docs = useMemo(() => data ?? [], [data]);
  const properties = useMemo(() => [...new Set(docs.map((d) => d.propertyName).filter(Boolean))].sort(), [docs]);
  const shown = docs
    .filter((d) => !tab || d.category === tab)
    .filter((d) => !search.trim() || d.name.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((d) => !property || d.propertyName === property);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading your documents…" />;

  const pageItems = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selected = shown.find((d) => d.id === selectedId) ?? pageItems[0];
  const jump = (fn) => (v) => { fn(v); setPage(1); };

  const tabs = [{ value: "", label: "All documents", count: docs.length }, ...DOC_CATEGORIES.map((c) => ({ ...c, count: docs.filter((d) => d.category === c.value).length }))];

  return (
    <div className="space-y-6">
      <PageHeader title="Documents" subtitle="Your property documents, securely in one place." />

      <div role="tablist" aria-label="Document type" className="flex flex-wrap gap-2 rounded-xl border border-line bg-white p-2">
        {tabs.map((t) => (
          <button key={t.value || "all"} type="button" role="tab" aria-selected={tab === t.value} onClick={() => jump(setTab)(t.value)}
            className={`rounded-lg px-4 py-2.5 text-sm transition-colors sm:min-w-40 sm:text-left ${tab === t.value ? "bg-brand-50 font-semibold text-brand-600" : "text-body hover:text-ink"}`}>
            {t.label} · {t.count}
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          title="Your document library"
          flush
          action={
            <div className="flex flex-col gap-3 sm:flex-row">
              <SearchInput value={search} onChange={jump(setSearch)} placeholder="Search documents…" className="sm:w-52" />
              <Select value={property} onChange={jump(setProperty)} options={properties} placeholder="All properties" className="sm:w-44" />
            </div>
          }
        >
          {shown.length === 0 ? (
            <p className="px-6 pb-8 pt-2 text-center text-sm text-body">{docs.length ? "No documents match these filters." : "Documents appear here once you reserve a plot."}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-140 text-left text-sm">
                  <thead className="bg-canvas text-xs text-body">
                    <tr><th className="px-6 py-3 font-medium">Document</th><th className="px-3 py-3 font-medium">Property</th><th className="px-3 py-3 font-medium">Date added</th><th className="px-6 py-3"><span className="sr-only">Open</span></th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {pageItems.map((d) => (
                      <tr key={d.id} onClick={() => setSelectedId(d.id)} className={`cursor-pointer ${selected?.id === d.id ? "bg-brand-50" : "hover:bg-canvas/60"}`}>
                        <td className="px-6 py-3.5">
                          <p className="font-semibold text-ink">{d.name}</p>
                          <p className="mt-0.5 text-xs text-body">{fileLine(d)}</p>
                        </td>
                        <td className="px-3 py-3.5 text-body">{d.propertyName}</td>
                        <td className="px-3 py-3.5 text-body">{d.status === "READY" ? (d.addedAt ? fullDate(d.addedAt) : "–") : <StateBadge states={DOCUMENT_STATES} value={d.status} />}</td>
                        <td className="px-6 py-3.5 text-right">
                          <Link to={d.id} onClick={(e) => e.stopPropagation()} className="inline-flex h-9 items-center rounded-md border border-line bg-white px-4 text-xs font-semibold text-brand-600 hover:border-brand-600">View</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} pageSize={PAGE_SIZE} total={shown.length} onChange={setPage} noun="documents" />
            </>
          )}
        </Panel>

        {selected && <Preview d={selected} />}
      </div>
      <p className="text-sm text-body">Documents are released according to payment and allocation status. Pending reservations do not include ownership documents.</p>
    </div>
  );
}

function Preview({ d }) {
  const cat = DOC_CATEGORIES.find((c) => c.value === d.category);
  return (
    <Panel title="Document preview" className="self-start">
      {cat && <span className="inline-block rounded-md bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600">{cat.badge}</span>}
      <div className="mt-4 rounded-lg border border-line bg-canvas p-6">
        <p className="border-b border-line pb-3 text-xs font-semibold uppercase tracking-wide text-brand-600">Landify</p>
        <p className="mt-5 text-2xl font-semibold uppercase leading-tight text-ink">{d.name}</p>
        <p className="mt-4 text-sm font-semibold uppercase text-brand-600">{d.propertyName}</p>
        {(d.plotRef || d.plotSize || d.location) && <p className="mt-2 text-xs text-body">{[d.plotRef && `Plot ${d.plotRef}`, d.plotSize && `${d.plotSize} sqm`].filter(Boolean).join(" · ")}{d.location ? <><br />{d.location}</> : null}</p>}
        {d.ownerName && <p className="mt-4 text-xs text-body">Registered owner<br />{d.ownerName}</p>}
      </div>
      <h3 className="mt-5 font-semibold text-ink">{d.name}</h3>
      <p className="mt-1 text-sm text-body">{[d.propertyName, d.plotRef].filter(Boolean).join(" · ")}</p>
      <p className="text-sm text-body">{fileLine(d)}{d.addedAt ? ` · Added ${fullDate(d.addedAt)}` : ""}</p>
      {d.status === "READY" ? (
        <Button variant="primary" to={d.id} className="mt-5 w-full">Open document <ArrowRight className="h-4 w-4" aria-hidden /></Button>
      ) : (
        <div className="mt-5"><StateBadge states={DOCUMENT_STATES} value={d.status} /></div>
      )}
    </Panel>
  );
}
