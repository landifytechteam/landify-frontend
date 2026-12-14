import { useState } from "react";
import { Copy, FileUp, Landmark } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, FormError, Notice } from "../dashboard/ui";
import { Field, Select } from "../dashboard/controls";
import { useToast } from "../dashboard/useToast";
import { NIGERIAN_BANKS } from "../../data/nigeria";
import { naira } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../ui/DraftNotice";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Manual payment (agreed 8 Dec 2026): the property's bank accounts, what to do,
 * then the receipt form. Used for the first payment (deposit or full price) and
 * for every later payment on a plan, of any amount up to the balance.
 *
 * props: planId, reservationId?, accounts[], reference, amountDue (suggested),
 *        maxAmount (the balance), minAmount?, question? (company's query), onSent(res)
 */
export function BankTransfer({ planId, reservationId, accounts, reference, amountDue, maxAmount, minAmount, companyName, question, onSent }) {
  const toast = useToast();
  const { user } = useAuth();
  const submit = useAction(clientApi.submitPayment);
  // Typed details are kept until the receipt is sent; the file has to be attached again after a reload
  const [form, setForm, draft] = useDraft(`client:pay:${planId ?? reservationId}`, () => ({ amountClaimed: amountDue ? String(amountDue) : "", datePaid: today(), payerName: user?.fullName ?? "", paidByOther: false, otherName: "", relationship: "", bank: "", transferRef: "" }));
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: typeof e === "string" ? e : e.target.type === "checkbox" ? e.target.checked : e.target.value }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied.`);
    } catch {
      toast("Couldn't copy. Select it and copy by hand.", "error");
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    const amount = Number(form.amountClaimed);
    if (!(amount > 0)) next.amountClaimed = "Enter the amount you sent.";
    else if (maxAmount != null && amount > maxAmount) next.amountClaimed = `That's more than your balance of ${naira(maxAmount)}.`;
    else if (minAmount && amount < minAmount) next.amountClaimed = `Your first payment must be at least ${naira(minAmount)}.`;
    if (!form.datePaid) next.datePaid = "When did you pay?";
    if (!form.payerName.trim()) next.payerName = "Name on the account the money came from.";
    if (form.paidByOther && !form.otherName.trim()) next.otherName = "Who paid for you?";
    if (form.paidByOther && !form.relationship.trim()) next.relationship = "How are they related to you?";
    if (!form.bank) next.bank = "Which bank did you pay from?";
    if (!form.transferRef.trim()) next.transferRef = "It's on your bank's receipt or debit alert.";
    if (!file) next.file = "Attach the receipt.";
    else if (file.size > 5 * 1024 * 1024) next.file = "The file must be 5 MB or smaller.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const res = await submit.run({ ...form, planId, reservationId, amountClaimed: amount, datePaid: new Date(form.datePaid).toISOString(), receiptFile: file });
    if (res) {
      draft.clear();
      setFile(null);
      toast("Receipt sent. We'll let you know once it's verified.");
      onSent?.(res);
    }
  };

  return (
    <div className="space-y-5">
      {accounts.length === 0 ? (
        <Notice tone="gold" title="Account details aren't available yet">{companyName || "The company"} hasn't added a bank account for this property. Please check back shortly, or contact them before paying.</Notice>
      ) : (
        <>
          <ol className="space-y-2 rounded-lg bg-brand-50 p-4 text-sm text-ink">
            <li><strong>1.</strong> Transfer to {accounts.length === 1 ? "the account" : "one of the accounts"} below from your bank app or at the bank.</li>
            {reference && <li><strong>2.</strong> Put your payment reference in the transfer narration.</li>}
            <li><strong>{reference ? 3 : 2}.</strong> Upload your receipt with the form below.</li>
            <li><strong>{reference ? 4 : 3}.</strong> Wait for {companyName || "the company"} to verify it. Your balance updates once it's verified.</li>
          </ol>
          {reference && (
            <div className="rounded-xl bg-brand-900 p-4 text-white">
              <p className="text-xs text-white/70">Your payment reference: put it in the transfer narration</p>
              <p className="mt-1 flex items-center gap-2 font-mono text-xl font-semibold tracking-wide">
                {reference}
                <button type="button" onClick={() => copy(reference, "Reference")} className="rounded p-1 text-gold-500 hover:bg-white/10" aria-label="Copy reference"><Copy className="h-4 w-4" /></button>
              </p>
            </div>
          )}
          {accounts.map((a) => (
            <div key={a.id ?? a.accountNumber} className="flex items-start gap-3 rounded-lg border border-line p-4">
              <Landmark className="mt-0.5 h-5 w-5 text-brand-600" aria-hidden />
              <div className="flex-1">
                <p className="font-semibold text-ink">{a.bankName}</p>
                <p className="flex items-center gap-2 font-mono text-lg text-ink">
                  {a.accountNumber}
                  <button type="button" onClick={() => copy(a.accountNumber, "Account number")} className="rounded p-1 text-brand-600 hover:bg-brand-50" aria-label={`Copy ${a.bankName} account number`}><Copy className="h-4 w-4" /></button>
                </p>
                <p className="text-sm text-body">{a.accountName}</p>
              </div>
            </div>
          ))}
          <p className="text-xs text-body">Only pay into these accounts. Landify will never ask you to pay into a personal account.</p>
        </>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-4 border-t border-line pt-5">
        <h3 className="font-semibold text-ink">Upload your receipt</h3>
        {question && <Notice tone="gold" title="The company asked">{question} Upload again with the answer or the right receipt.</Notice>}
        <DraftNotice draft={draft} />
        <FormError>{submit.error}</FormError>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount you paid (₦)" type="number" min="1" value={form.amountClaimed} onChange={set("amountClaimed")} error={errors.amountClaimed} />
          <Field label="Date you paid" type="date" max={today()} value={form.datePaid} onChange={set("datePaid")} error={errors.datePaid} />
        </div>
        <Field label="Name on the paying account" value={form.payerName} onChange={set("payerName")} error={errors.payerName} />
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={form.paidByOther} onChange={set("paidByOther")} className="h-4 w-4 accent-brand-600" />
          Someone else paid for me
        </label>
        {form.paidByOther && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Their name" value={form.otherName} onChange={set("otherName")} error={errors.otherName} />
            <Field label="Relationship" value={form.relationship} onChange={set("relationship")} error={errors.relationship} placeholder="e.g. Brother" />
          </div>
        )}
        <div>
          <Select label="Bank you paid from" value={form.bank} onChange={set("bank")} options={NIGERIAN_BANKS} placeholder="Choose your bank" />
          {errors.bank && <p className="mt-1.5 text-xs text-red-600">{errors.bank}</p>}
        </div>
        <Field label="Transaction reference / session ID" value={form.transferRef} onChange={set("transferRef")} error={errors.transferRef} placeholder="From your bank's receipt" />
        <div>
          <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-4 ${errors.file ? "border-red-500" : "border-line hover:border-brand-600"}`}>
            <FileUp className="h-5 w-5 text-brand-600" aria-hidden />
            <span className="text-sm text-ink">{file ? file.name : "Attach receipt (image or PDF, up to 5 MB)"}</span>
            <input type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErrors((x) => ({ ...x, file: undefined })); }} />
          </label>
          {errors.file && <p className="mt-1.5 text-xs text-red-600">{errors.file}</p>}
        </div>
        <Button type="submit" variant="primary" className="w-full sm:w-auto" loading={submit.busy} disabled={accounts.length === 0}>Send receipt</Button>
      </form>
    </div>
  );
}
