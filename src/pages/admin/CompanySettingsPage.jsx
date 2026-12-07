import { useState } from "react";
import { Landmark, Plus, Save, Trash2 } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel, StatusBadge } from "../../components/dashboard/ui";
import { Field, Select, Toggle } from "../../components/dashboard/controls";
import { Modal } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { PAYMENT_MODES } from "../../data/statuses";
import { NIGERIAN_BANKS } from "../../data/nigeria";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

const KYC_FIELDS = [
  ["idNumber", "NIN or BVN"],
  ["idDocument", "ID document upload"],
  ["selfie", "Selfie"],
  ["dateOfBirth", "Date of birth"],
  ["address", "Residential address"],
];

/** /admin/settings: per-company rules (Architecture p.5, p.8 CompanySettings). */
export default function CompanySettingsPage() {
  const toast = useToast();
  const { data, error, reload } = useRequest(adminApi.getSettings, {});
  const save = useAction(adminApi.updateSettings);
  // Unsaved changes survive a reload or an expired session; saving clears them
  const [draft, setDraft, kept] = useDraft("admin:settings", {});
  const s = { ...data, ...draft };
  const dirty = Object.keys(draft).length > 0;

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading settings…" />;

  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }));
  const num = (key) => (e) => set(key)(e.target.value === "" ? "" : Number(e.target.value));

  const submit = async () => {
    if (s.refundDeductionPct < 30 || s.refundDeductionPct > 40) return toast("Refund deduction must be between 30% and 40%.", "error");
    if (s.paymentMode === "MANUAL" && !data.collectionAccounts.some((a) => a.isActive)) return toast("Manual mode needs at least one active bank account below.", "error");
    if (await save.run(draft)) {
      setDraft({});
      reload();
      toast("Settings saved.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company settings"
        subtitle="Rules that apply to every client and partner of your company."
        actions={<Button variant="primary" icon={Save} disabled={!dirty} loading={save.busy} onClick={submit}>Save changes</Button>}
      />
      <DraftNotice draft={kept} />
      <FormError>{save.error}</FormError>

      <Panel title="Payment mode" subtitle="How clients pay you. Everything after confirmation works the same in both modes.">
        <div className="grid gap-3 md:grid-cols-2">
          {PAYMENT_MODES.map((m) => (
            <label key={m.value} className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${s.paymentMode === m.value ? "border-brand-600 bg-brand-50/60" : "border-line"}`}>
              <input type="radio" name="paymentMode" checked={s.paymentMode === m.value} onChange={() => set("paymentMode")(m.value)} className="mt-1 accent-brand-600" />
              <span>
                <span className="block font-semibold text-ink">{m.label}</span>
                <span className="block text-sm text-body">{m.help}</span>
              </span>
            </label>
          ))}
        </div>
        {s.paymentMode === "GATEWAY" && <div className="mt-4"><Notice tone="gold" title="Gateway setup needed">Your Paystack or Flutterwave account and webhook keys are connected by Landify. How failed or unrecorded gateway payments are handled is open item 2.</Notice></div>}
        {draft.paymentMode && draft.paymentMode !== data.paymentMode && <div className="mt-4"><Notice tone="gold" title="Switching mode">Whether a company can switch mode while clients have active plans is still being decided (open item E).</Notice></div>}
        {s.paymentMode === "MANUAL" && (
          <div className="mt-4 max-w-xs">
            <Field label="Receipt review window (working days)" type="number" min="1" max="10" value={s.receiptReviewDays} onChange={num("receiptReviewDays")} hint="Receipts older than this are flagged overdue." />
          </div>
        )}
      </Panel>

      {s.paymentMode === "MANUAL" && <CollectionAccounts accounts={data.collectionAccounts} onChanged={reload} />}

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Missed payments" subtitle="The default path (Architecture p.14).">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Grace period (days)" type="number" min="0" value={s.gracePeriodDays} onChange={num("gracePeriodDays")} />
            <Field label="Final notice window (days)" type="number" min="1" value={s.finalNoticeDays} onChange={num("finalNoticeDays")} />
            <Field label="Refund deduction (%)" type="number" min="30" max="40" value={s.refundDeductionPct} onChange={num("refundDeductionPct")} hint="Between 30% and 40% (PRD 4.4)." error={s.refundDeductionPct !== "" && (s.refundDeductionPct < 30 || s.refundDeductionPct > 40) ? "Must be 30–40%." : undefined} />
          </div>
        </Panel>

        <Panel title="Documents and commission">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title documents turnaround (days)" type="number" min="1" value={s.docTurnaroundDays} onChange={num("docTurnaroundDays")} hint="Shown to clients while documents are processing." />
            <Field label="Partner commission (%)" type="number" min="0" max="100" step="0.5" value={s.commissionRatePct} onChange={num("commissionRatePct")} hint="When it counts as earned and payout rules: open item 3." />
          </div>
        </Panel>

        <Panel title="KYC requirements" subtitle="What clients provide when they reserve a plot.">
          <ul className="space-y-3">
            {KYC_FIELDS.map(([key, label]) => (
              <li key={key} className="flex items-center justify-between gap-4">
                <span className="text-sm text-ink">{label}</span>
                <Toggle label={label} checked={Boolean(s.kycRequirements?.[key])} onChange={(v) => set("kycRequirements")({ ...s.kycRequirements, [key]: v })} />
              </li>
            ))}
          </ul>
          <div className="mt-4 max-w-xs">
            <Field label="Failed checks before restriction" type="number" min="1" value={s.kycMaxFlags} onChange={num("kycMaxFlags")} hint="Open item 6 sets the platform default." />
          </div>
        </Panel>

        <Panel title="Sales partner checks" subtitle="Run on every partner application.">
          <ul className="space-y-3">
            {[["bankNameMatch", "Payout account name must match their own name"], ["idVerified", "NIN or BVN must be verified"]].map(([key, label]) => (
              <li key={key} className="flex items-center justify-between gap-4">
                <span className="text-sm text-ink">{label}</span>
                <Toggle label={label} checked={Boolean(s.partnerChecks?.[key])} onChange={(v) => set("partnerChecks")({ ...s.partnerChecks, [key]: v })} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function CollectionAccounts({ accounts, onChanged }) {
  const toast = useToast();
  const save = useAction(adminApi.saveCollectionAccount);
  const remove = useAction(adminApi.removeCollectionAccount);
  const [editing, setEditing] = useState(null);

  const del = async (a) => {
    if (!window.confirm(`Remove ${a.bankName} ${a.accountNumber}?`)) return;
    if (await remove.run(a.id)) onChanged();
    else toast(remove.lastError() ?? "Couldn't remove it.", "error");
  };

  return (
    <Panel title="Collection bank accounts" subtitle="Clients see the active ones with a unique payment reference." action={<Button icon={Plus} onClick={() => setEditing({ bankName: "", accountName: "", accountNumber: "" })}>Add account</Button>}>
      <ul className="divide-y divide-line">
        {accounts.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
            <Landmark className="h-5 w-5 text-brand-600" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{a.bankName} · {a.accountNumber}</p>
              <p className="text-sm text-body">{a.accountName}</p>
            </div>
            <StatusBadge tone={a.isActive ? "green" : "grey"}>{a.isActive ? "Shown to clients" : "Hidden"}</StatusBadge>
            <Toggle label={`Show ${a.bankName} to clients`} checked={a.isActive} onChange={async (v) => (await save.run({ ...a, isActive: v })) && onChanged()} />
            <button type="button" onClick={() => del(a)} className="rounded p-2 text-red-700 hover:bg-red-50" aria-label={`Remove ${a.bankName} account`}><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Add a collection account">
        {editing && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await save.run(editing)) {
                toast("Account added.");
                setEditing(null);
                onChanged();
              }
            }}
          >
            <FormError>{save.error}</FormError>
            <Select label="Bank" value={editing.bankName} onChange={(v) => setEditing({ ...editing, bankName: v })} options={NIGERIAN_BANKS} placeholder="Choose a bank" />
            <Field label="Account number" inputMode="numeric" maxLength={10} value={editing.accountNumber} onChange={(e) => setEditing({ ...editing, accountNumber: e.target.value.replace(/\D/g, "") })} />
            <Field label="Account name" value={editing.accountName} onChange={(e) => setEditing({ ...editing, accountName: e.target.value })} />
            <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
              <Button onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={save.busy} disabled={!editing.bankName || editing.accountNumber.length !== 10 || !editing.accountName.trim()}>Save account</Button>
            </div>
          </form>
        )}
      </Modal>
    </Panel>
  );
}
