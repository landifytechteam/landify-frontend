import { useState } from "react";
import { Landmark, Pencil, Save } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { useDraft } from "../../context/useDraft";
import { partnerApi } from "../../context/salespartner/partnerApi";
import { Button, FormError, Panel } from "../dashboard/ui";
import { Field, Select } from "../dashboard/controls";
import { DraftNotice } from "../ui/DraftNotice";
import { useToast } from "../dashboard/useToast";
import { NIGERIAN_BANKS } from "../../data/nigeria";

const EMPTY = { bankName: "", accountNumber: "", accountName: "" };
const masked = (n = "") => (n.length > 4 ? `•••• ${n.slice(-4)}` : n);

/**
 * Settings → "Payout bank account": where a partner's commissions are paid.
 *   PATCH /partners/payout-bank { bankName, accountNumber, accountName, bankCode? }
 * The saved account is read from GET /me (there's no GET route for it).
 */
export function PayoutBankPanel() {
  const toast = useToast();
  const saved = useRequest(partnerApi.getPayoutBank, {});
  const save = useAction(partnerApi.updatePayoutBank);
  const [editing, setEditing] = useState(false);
  const [form, setForm, draft] = useDraft("partner:payout-bank", EMPTY);
  const [touched, setTouched] = useState(false);

  const current = saved.data;
  const showForm = editing || !current || draft.restored;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: typeof e === "string" ? e : k === "accountNumber" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value }));
  const errors = {
    bankName: !form.bankName && "Choose your bank.",
    accountNumber: form.accountNumber.length !== 10 && "Account numbers are 10 digits (NUBAN).",
    accountName: form.accountName.trim().length < 3 && "Enter the name on the account.",
  };
  const show = (k) => (touched ? errors[k] || undefined : undefined);

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    const ok = await save.run({ bankName: form.bankName, accountNumber: form.accountNumber, accountName: form.accountName.trim() });
    if (!ok) return;
    draft.discard();
    setTouched(false);
    setEditing(false);
    saved.reload();
    toast("Payout account saved. Commissions will be paid here.");
  };

  return (
    <Panel id="payout" title="Payout bank account" subtitle="Where your commissions are paid. Use an account in your own name.">
      {current && !showForm ? (
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Landmark className="h-5 w-5" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">{current.bankName} · {masked(current.accountNumber)}</p>
            <p className="text-sm text-body">{current.accountName}</p>
          </div>
          <Button icon={Pencil} onClick={() => { setForm({ ...EMPTY, bankName: current.bankName }); setEditing(true); }}>Change account</Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <DraftNotice draft={draft} />
          <FormError>{save.error}</FormError>
          {!current && !saved.error && saved.data !== undefined && <p className="text-sm text-body">No payout account yet. Add one so the company can pay your commissions.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Select label="Bank" value={form.bankName} onChange={set("bankName")} options={NIGERIAN_BANKS} placeholder="Choose your bank" />
              {show("bankName") && <span className="mt-1.5 block text-xs text-red-600">{show("bankName")}</span>}
            </div>
            <Field label="Account number" inputMode="numeric" maxLength={10} value={form.accountNumber} onChange={set("accountNumber")} error={show("accountNumber")} placeholder="0123456789" />
          </div>
          <Field label="Account name" value={form.accountName} onChange={set("accountName")} error={show("accountName")} hint="Exactly as your bank shows it." autoComplete="name" />
          <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
            {current && <Button onClick={() => { draft.discard(); setTouched(false); setEditing(false); }}>Cancel</Button>}
            <Button type="submit" variant="primary" icon={Save} loading={save.busy}>Save payout account</Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
