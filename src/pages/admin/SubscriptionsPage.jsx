import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button, ErrorState, FormError, LoadingState, PageHeader, Panel, StatusBadge } from "../../components/dashboard/ui";
import { Field, Select, Tabs } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { useToast } from "../../components/dashboard/useToast";
import { fullDate } from "../../utils/format";

const FIELD_TYPES = [
  { value: "text", label: "Short answer" },
  { value: "textarea", label: "Long answer" },
  { value: "date", label: "Date" },
  { value: "select", label: "Choose from a list" },
];

/** /admin/subscriptions: submitted subscription forms (with lead source) + the form builder. */
export default function SubscriptionsPage() {
  const [tab, setTab] = useState("submissions");
  return (
    <div className="space-y-6">
      <PageHeader title="Subscriptions" subtitle="Every reservation comes with your subscription form. The lead source shows which sales partner's link was used." />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "submissions", label: "Submissions" }, { value: "builder", label: "Form builder" }]} />
      {tab === "submissions" ? <Submissions /> : <FormBuilder />}
    </div>
  );
}

function Submissions() {
  const { data, loading, error, reload } = useRequest(adminApi.getSubscriptions, {});
  const form = useRequest(adminApi.getSubscriptionForm, {});
  const [openId, setOpenId] = useState(null);
  const open = data?.find((s) => s.id === openId);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel flush>
        <DataTable
          rows={data}
          loading={loading}
          minWidth={620}
          onRowClick={(s) => setOpenId(s.id)}
          selectedKey={openId}
          columns={[
            { key: "client", header: "Client", render: (s) => <Stacked main={s.clientName} sub={fullDate(s.createdAt)} /> },
            { key: "property", header: "Property", render: (s) => s.propertyName },
            { key: "source", header: "Lead source", render: (s) => (s.leadPartner ? <StatusBadge tone="blue">{s.leadPartner}</StatusBadge> : <StatusBadge>Direct</StatusBadge>) },
          ]}
          empty="No subscriptions yet."
        />
      </Panel>
      <Panel title={open ? `${open.clientName}'s answers` : "Answers"} subtitle={open ? open.propertyName : "Pick a submission to read it."}>
        {open && (
          <dl className="space-y-4">
            {(form.data?.fields ?? []).map((f) => (
              <div key={f.id}>
                <dt className="text-sm text-body">{f.label}</dt>
                <dd className="mt-1 font-medium text-ink">{open.answers?.[f.id] || "–"}</dd>
              </div>
            ))}
          </dl>
        )}
      </Panel>
    </div>
  );
}

const newField = () => ({ id: `f${Date.now()}`, label: "", type: "text", required: false, options: [] });

function FormBuilder() {
  const toast = useToast();
  const { data, error, reload } = useRequest(adminApi.getSubscriptionForm, {});
  const save = useAction(adminApi.saveSubscriptionForm);
  const [draft, setDraft] = useState(null); // null = not edited yet → show saved fields
  const fields = draft ?? data?.fields ?? [];

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;

  const update = (i, changes) => setDraft(fields.map((f, j) => (j === i ? { ...f, ...changes } : f)));
  const move = (i, by) => {
    const next = [...fields];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setDraft(next);
  };
  const submit = async () => {
    if (fields.some((f) => !f.label.trim())) return toast("Every question needs a label.", "error");
    if (fields.some((f) => f.type === "select" && f.options.length < 2)) return toast("List questions need at least two choices.", "error");
    if (await save.run({ fields })) {
      setDraft(null);
      reload();
      toast("Subscription form saved. New reservations use it straight away.");
    }
  };

  return (
    <Panel
      title="Your subscription form"
      subtitle="Clients fill this in when they reserve a plot, after the standard details (name, contact, KYC). The sales partner's link is recorded automatically."
      action={<Button variant="primary" icon={Save} loading={save.busy} disabled={!draft} onClick={submit}>Save form</Button>}
    >
      <FormError>{save.error}</FormError>
      <ol className="space-y-3">
        {fields.map((f, i) => (
          <li key={f.id} className="rounded-xl border border-line p-4">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_auto]">
              <Field label={`Question ${i + 1}`} value={f.label} onChange={(e) => update(i, { label: e.target.value })} placeholder="e.g. Next of kin full name" />
              <Select label="Answer type" value={f.type} onChange={(type) => update(i, { type })} options={FIELD_TYPES} />
              <div className="flex items-end gap-1">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-2.5 text-body hover:bg-canvas disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                <button type="button" disabled={i === fields.length - 1} onClick={() => move(i, 1)} className="rounded p-2.5 text-body hover:bg-canvas disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                <button type="button" onClick={() => setDraft(fields.filter((_, j) => j !== i))} className="rounded p-2.5 text-red-700 hover:bg-red-50" aria-label="Remove question"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
            {f.type === "select" && (
              <Field className="mt-3" label="Choices (comma separated)" value={f.options.join(", ")} onChange={(e) => update(i, { options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) })} />
            )}
            <label className="mt-3 flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={f.required} onChange={(e) => update(i, { required: e.target.checked })} className="h-4 w-4 accent-brand-600" />
              Required
            </label>
          </li>
        ))}
      </ol>
      <Button icon={Plus} className="mt-4" onClick={() => setDraft([...fields, newField()])}>Add question</Button>
      <p className="mt-4 text-xs text-body">Open item 11: whether a receipt field stays on this form for manual-payment companies is still being decided.</p>
    </Panel>
  );
}
