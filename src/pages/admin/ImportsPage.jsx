import { useState } from "react";
import { Download, FileUp } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button, ErrorState, FormError, Notice, PageHeader, Panel, StatusBadge } from "../../components/dashboard/ui";
import { Select } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { useToast } from "../../components/dashboard/useToast";
import { downloadCsv } from "../../utils/csv";
import { fullDateTime } from "../../utils/format";

// Column headings each import expects. Must match the backend's import job.
const TEMPLATES = {
  clients: { label: "Existing clients", columns: ["fullName", "email", "phone", "state"], sample: ["Ada Obi", "ada@example.com", "08031234567", "Lagos"] },
  payments: { label: "Past payments", columns: ["email", "propertyName", "amountPaid", "datePaid"], sample: ["ada@example.com", "Eden Cresent", "500000", "2026-03-01"] },
};

/** /admin/imports: bring existing clients and payments in from a spreadsheet (CSV), with an error report. */
export default function ImportsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useRequest(adminApi.getImports, {});
  const create = useAction(adminApi.createImport);
  const [kind, setKind] = useState("clients");
  const [openId, setOpenId] = useState(null);
  const open = data?.find((j) => j.id === openId);
  const template = TEMPLATES[kind];

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) return toast("Choose a .csv file (save your spreadsheet as CSV).", "error");
    const job = await create.run({ kind, file });
    if (job) {
      toast(job.errors.length ? `Imported ${job.imported} of ${job.rows} rows. See the errors below.` : `All ${job.rows} rows imported.`, job.errors.length ? "error" : "success");
      reload();
      setOpenId(job.id);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Data import" subtitle="Move existing clients and their past payments into Landify, so they don't sign in to an empty dashboard." />
      <Notice tone="gold" title="Open item 13">When migration happens relative to the client dashboard launch is still being planned.</Notice>

      <Panel title="Upload a CSV">
        <div className="grid gap-4 md:grid-cols-[260px_1fr] md:items-end">
          <Select label="What are you importing?" value={kind} onChange={setKind} options={Object.entries(TEMPLATES).map(([value, t]) => ({ value, label: t.label }))} />
          <div className="flex flex-wrap gap-3">
            <Button icon={Download} onClick={() => downloadCsv(`${kind}-template.csv`, template.columns.map((c, i) => ({ header: c, value: () => template.sample[i] })), [{}])}>Download template</Button>
            <label className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-brand-600 bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 ${create.busy ? "pointer-events-none opacity-60" : ""}`}>
              <FileUp className="h-4 w-4" aria-hidden />
              {create.busy ? "Checking rows…" : "Upload CSV"}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} />
            </label>
          </div>
        </div>
        <p className="mt-3 text-xs text-body">Columns: {template.columns.join(", ")}. Rows with errors are skipped and listed in the report; fix them and upload just those rows again.</p>
        <div className="mt-3"><FormError>{create.error}</FormError></div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel title="Past imports" flush>
          {error && !data ? (
            <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
          ) : (
            <DataTable
              rows={data}
              loading={loading}
              minWidth={560}
              onRowClick={(j) => setOpenId(j.id)}
              selectedKey={openId}
              empty="No imports yet."
              columns={[
                { key: "file", header: "File", render: (j) => <Stacked main={j.fileName} sub={fullDateTime(j.createdAt)} /> },
                { key: "kind", header: "Type", render: (j) => TEMPLATES[j.kind]?.label ?? j.kind },
                { key: "rows", header: "Imported", render: (j) => `${j.imported} / ${j.rows}` },
                { key: "status", header: "Result", render: (j) => <StatusBadge tone={j.errors.length ? "gold" : "green"}>{j.errors.length ? `${j.errors.length} errors` : "Complete"}</StatusBadge> },
              ]}
            />
          )}
        </Panel>
        <Panel title="Error report" subtitle={open ? open.fileName : "Pick an import to see its errors."}>
          {open && (open.errors.length === 0 ? (
            <p className="text-sm text-brand-600">No errors. Every row was imported.</p>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {open.errors.map((e, i) => (
                  <li key={i} className="flex gap-3 py-2.5 text-sm">
                    <span className="w-16 shrink-0 font-semibold text-ink">Row {e.row}</span>
                    <span className="text-body">{e.message}</span>
                  </li>
                ))}
              </ul>
              <Button className="mt-4" icon={Download} onClick={() => downloadCsv(`errors-${open.fileName}`, [{ header: "row", value: (e) => e.row }, { header: "error", value: (e) => e.message }], open.errors)}>Download error report</Button>
            </>
          ))}
        </Panel>
      </div>
    </div>
  );
}
