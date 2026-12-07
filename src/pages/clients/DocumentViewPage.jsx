import { useParams } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, LoadingState, Notice } from "../../components/dashboard/ui";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { DOCUMENT_STATES } from "../../data/statuses";
import { fullDate } from "../../utils/format";
import { DOC_CATEGORIES } from "../../components/client/documentInfo";

/**
 * /clients/documents/:documentId (GET /client/documents/:id).
 * Download asks for a short-lived private link (GET /documents/:id/download-url, p.16).
 * If the backend sends a `previewUrl`, the file itself is shown under the summary.
 */
export default function DocumentViewPage() {
  const { documentId } = useParams();
  const toast = useToast();
  const { data: d, error, reload } = useRequest(clientApi.getDocument, documentId);
  const download = useAction(clientApi.getDownloadUrl);

  const back = <Button icon={ArrowLeft} to="/clients/documents" className="h-9! text-xs!">Back to documents</Button>;
  if (error && !d) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!d) return <LoadingState label="Loading document…" />;

  const cat = DOC_CATEGORIES.find((c) => c.value === d.category);
  const onDownload = async () => {
    const res = await download.run(d.id);
    if (res?.url) window.open(res.url, "_blank", "noopener");
    else if (res) toast("The server didn't return a download link.", "error");
    else toast(download.lastError() ?? "Couldn't open the document.", "error");
  };
  const facts = [
    { label: "Registered owner", value: d.ownerName },
    { label: "Plot reference", value: d.plotRef },
    { label: "Plot size", value: d.plotSize && `${d.plotSize} sqm` },
    { label: "Allocation date", value: d.allocationDate && fullDate(d.allocationDate) },
    { label: "Date added", value: d.addedAt && fullDate(d.addedAt) },
  ].filter((f) => f.value);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">{cat?.value === "OWNERSHIP" ? "Ownership document" : cat?.badge ?? "Document"}</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "Documents", to: "/clients/documents" }, { label: [d.name, d.propertyName].filter(Boolean).join(" · ") }]} /></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {back}
        {d.status === "READY" && <Button variant="primary" icon={Download} loading={download.busy} onClick={onDownload} className="h-9! text-xs!">Download {String(d.fileType ?? "PDF").toUpperCase()}</Button>}
      </div>

      {d.status !== "READY" && (
        <Notice tone="gold" title="Not ready yet">
          <span className="mb-1 flex items-center gap-2"><StateBadge states={DOCUMENT_STATES} value={d.status} /></span>
          {d.availableWhen ?? "It becomes available at a later step of your plan."}
        </Notice>
      )}

      <article className="mx-auto max-w-3xl rounded-2xl border border-line bg-white p-6 sm:p-10">
        <header className="flex items-center justify-between gap-4 border-b border-line pb-5">
          <p className="text-2xl font-semibold text-brand-600">Landify</p>
          <p className="text-xs font-semibold uppercase tracking-wide text-body">{cat?.value === "OWNERSHIP" ? "Property ownership" : cat?.badge ?? "Document"}</p>
        </header>
        <h2 className="mt-8 text-3xl font-semibold text-ink">{d.name}</h2>
        <p className="mt-3 text-sm font-semibold uppercase text-brand-600">{[d.propertyName, d.location].filter(Boolean).join(" · ")}</p>
        {facts.length > 0 && (
          <dl className="mt-8 grid gap-4 rounded-xl bg-canvas p-6 sm:grid-cols-[1fr_1fr]">
            {facts.map((f) => (
              <div key={f.label} className="contents">
                <dt className="text-sm text-body">{f.label}</dt>
                <dd className="text-sm font-medium text-ink">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {d.summary && (
          <section className="mt-8">
            <h3 className="font-semibold text-ink">Property record</h3>
            <p className="mt-3 text-sm leading-6 text-body">{d.summary}</p>
          </section>
        )}
        {d.previewUrl && (
          <iframe title={d.name} src={d.previewUrl} className="mt-8 h-140 w-full rounded-lg border border-line" />
        )}
        <footer className="mt-10 border-t border-line pt-5">
          <p className="text-sm text-brand-600">{[d.propertyName, d.plotRef].filter(Boolean).join(" · ")}</p>
          <p className="mt-3 text-xs text-body">Document preview{d.pageCount ? ` · ${d.pageCount} page${d.pageCount === 1 ? "" : "s"}` : ""}</p>
        </footer>
      </article>
    </div>
  );
}
