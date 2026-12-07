import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, CreditCard, FileUp, Landmark, LockKeyhole } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Select } from "../../components/dashboard/controls";
import { useToast } from "../../components/dashboard/useToast";
import { SummaryRows } from "../../components/client/PlanPieces";
import { NIGERIAN_BANKS } from "../../data/nigeria";
import { fullDate, naira } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

const METHOD_INFO = {
  CARD: { label: "Debit / credit card", detail: "Continue to secure card checkout (Paystack). Confirmed automatically.", icon: CreditCard, extra: "VISA / Mastercard / Verve" },
  BANK_TRANSFER: { label: "Bank transfer", detail: "Transfer at your bank, then upload the receipt. The company verifies it.", icon: Landmark },
};

/**
 * /clients/pay/:instalmentId: deposit, instalment or outright payment.
 * GET /instalments/:id/payment-instructions says which methods the company
 * takes (p.11), so nothing here is hard-coded:
 *   CARD          → POST /instalments/:id/checkout → redirect to Paystack/Flutterwave.
 *                   Card details are typed THERE, never on Landify (keeps us out of PCI scope).
 *   BANK_TRANSFER → bank details + reference, then upload the receipt (POST /payment-submissions).
 */
export default function PayPage() {
  const { instalmentId } = useParams();
  const { data, error, reload } = useRequest(clientApi.getPaymentInstructions, instalmentId);

  if (error && !data) return <div className="space-y-4"><Button icon={ArrowLeft} to="/clients/payments" className="h-9! text-xs!">Back to payments</Button><ErrorState message={error} onRetry={reload} /></div>;
  if (!data) return <LoadingState label="Getting payment details…" />;
  return <Pay data={data} />;
}

function Pay({ data }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { instalment: inst, plan } = data;
  const methods = data.methods ?? (data.mode === "MANUAL" ? ["BANK_TRANSFER"] : ["CARD"]);
  const [method, setMethod] = useState(methods[0]);
  const checkout = useAction(clientApi.startGatewayCheckout);

  const isDeposit = inst.kind === "DEPOSIT" || inst.number === 0;
  const isOutright = inst.kind === "OUTRIGHT";
  const fee = method === "CARD" ? Number(data.fee ?? 0) : 0;
  const total = data.amountDue + fee;
  const back = plan.reservationId && (isDeposit || isOutright)
    ? { to: `/clients/reservations/${plan.reservationId}`, label: "Back to reservation" }
    : { to: `/clients/plans/${plan.id}`, label: "Back to plan" };

  const payByCard = async () => {
    const res = await checkout.run(inst.id);
    if (res?.checkoutUrl) window.location.assign(res.checkoutUrl);
    else if (res) toast("The server didn't return a checkout link.", "error");
  };

  const title = isOutright ? "Pay purchase price" : isDeposit ? "Pay reservation deposit" : "Make payment";
  const subtitle = isDeposit ? `Complete your initial deposit to activate your ${plan.propertyName} Flex Plan.` : "Keep your ownership journey moving forward.";

  if (inst.status === "PAID") {
    return (
      <div className="space-y-6">
        <PageHeader title={title} subtitle={`${plan.propertyName} · ${inst.label}`} />
        <Notice icon={CheckCircle2} title="Nothing left to pay on this instalment">Thank you. Your receipt is in Payments.</Notice>
        <Button to="/clients/payments">Go to payments</Button>
      </div>
    );
  }

  if (data.pendingSubmission) {
    const s = data.pendingSubmission;
    return (
      <div className="space-y-6">
        <PageHeader title={title} subtitle={`${plan.propertyName} · ${inst.label}`} />
        <Notice tone="gold" title={`Payment of ${naira(s.amountClaimed ?? s.amount)} is being verified`}>
          Please don't pay again while it's processing. Your due date counts from the day your money arrived, not the day it's checked.
        </Notice>
        <Button variant="primary" to={`/clients/payments/${s.paymentId ?? s.id}`}>View payment status</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle} />
      <Button icon={ArrowLeft} to={back.to} className="h-9! text-xs!">{back.label}</Button>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Payment details">
          <div className="space-y-5">
            <Field label="Property & plan" value={[plan.propertyName, plan.reference, plan.planLabel].filter(Boolean).join(" · ")} readOnly />
            <Field
              label="Amount to pay"
              value={naira(data.amountDue)}
              readOnly
              hint={isOutright ? "Full purchase price" : isDeposit ? `Initial deposit${plan.depositPct ? ` · ${plan.depositPct}% of the property purchase price` : ""}` : `${inst.label} · Due ${fullDate(inst.dueDate)}`}
            />
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <h3 className="font-semibold text-ink">Payment method</h3>
            <fieldset className="mt-3 space-y-3">
              <legend className="sr-only">Payment method</legend>
              {methods.map((m) => {
                const info = METHOD_INFO[m];
                if (!info) return null;
                const Icon = info.icon;
                return (
                  <label key={m} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-4 transition-colors ${method === m ? "border-brand-600 bg-brand-50" : "border-line hover:border-brand-600/50"}`}>
                    <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} className="h-4 w-4 accent-brand-600" />
                    <Icon className="h-5 w-5 text-brand-600" aria-hidden />
                    <span className="flex-1">
                      <span className="block font-semibold text-brand-700">{info.label}</span>
                      <span className="block text-xs text-body">{info.detail}</span>
                    </span>
                    {info.extra && <span className="hidden text-xs text-body sm:block">{info.extra}</span>}
                  </label>
                );
              })}
            </fieldset>
          </div>

          {method === "CARD" ? (
            <p className="mt-5 flex items-start gap-2 text-sm text-brand-600">
              <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              You'll enter your card on Paystack's secure page. Landify never sees or stores your card details.
            </p>
          ) : (
            <BankTransfer data={data} onSent={(res) => navigate(`/clients/payments/${res.paymentId ?? res.id}`, { replace: true })} />
          )}
        </Panel>

        <Panel title="Payment summary" className="self-start">
          <span className="inline-block rounded-md bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600">
            {isOutright ? "Full payment" : isDeposit ? `Initial deposit${plan.depositPct ? ` · ${plan.depositPct}%` : ""}` : inst.number && plan.instalmentCount ? `Instalment ${inst.number} of ${plan.instalmentCount}` : inst.label}
          </span>
          <h3 className="mt-4 text-2xl font-semibold text-ink">{plan.propertyName}</h3>
          <p className="mt-1 text-sm text-body">{[plan.plotRef && `Plot ${plan.plotRef}`, plan.propertyLocation, plan.plotSize && `${plan.plotSize} sqm`].filter(Boolean).join(" · ")}</p>
          <SummaryRows className="mt-4 border-t border-line pt-2" rows={isDeposit || isOutright ? [
            { label: isOutright ? "Purchase price" : "Initial deposit", value: naira(data.amountDue) },
            { label: "Transaction fee", value: naira(fee) },
            !isOutright && { label: "Property purchase price", value: naira(plan.totalPrice) },
            !isOutright && { label: "Balance after deposit", value: naira(plan.totalPrice - data.amountDue) },
          ] : [
            { label: "Instalment amount", value: naira(data.amountDue) },
            { label: "Transaction fee", value: naira(fee) },
            { label: "Amount paid to date", value: naira(plan.amountPaid ?? 0) },
            { label: "Current outstanding", value: naira(plan.balance ?? 0) },
          ]} />
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-sm text-body">Total to pay</p>
            <p className="mt-1 text-4xl font-semibold text-brand-600">{naira(total)}</p>
          </div>
          <FormError>{checkout.error}</FormError>
          {method === "CARD" ? (
            <Button variant="primary" className="mt-5 w-full" loading={checkout.busy} onClick={payByCard}>Pay {naira(total)} securely <ArrowRight className="h-4 w-4" aria-hidden /></Button>
          ) : (
            <Button variant="primary" type="submit" form="receipt-form" className="mt-5 w-full">Send receipt <ArrowRight className="h-4 w-4" aria-hidden /></Button>
          )}
          <p className="mt-4 text-xs text-body">
            {isDeposit ? "Your Flex Plan activates after deposit verification." : "Your balance updates after payment verification. You can track the transaction in Payments."}
          </p>
        </Panel>
      </div>
    </div>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

/** Bank transfer: where to pay, then the receipt form (submitted by the summary's button too). */
function BankTransfer({ data, onSent }) {
  const toast = useToast();
  const { user } = useAuth();
  const submit = useAction(clientApi.submitPayment);
  // Typed details are kept until the receipt is sent; the file has to be attached again after a reload
  const [form, setForm, draft] = useDraft(`client:pay:${data.instalment?.id ?? data.plan?.id}`, () => ({ amountClaimed: String(data.amountDue), datePaid: today(), payerName: user?.fullName ?? "", paidByOther: false, otherName: "", relationship: "", bank: "", transferRef: "" }));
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
    if (!(Number(form.amountClaimed) > 0)) next.amountClaimed = "Enter the amount you sent.";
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
    const res = await submit.run(data.instalment.id, { ...form, planId: data.plan.id, amountClaimed: Number(form.amountClaimed), datePaid: new Date(form.datePaid).toISOString(), receiptName: file.name, receiptFile: file });
    if (res) {
      draft.clear();
      toast("Receipt sent. We'll tell you once it's verified.");
      onSent(res);
    }
  };

  return (
    <div className="mt-5 space-y-5">
      <div className="rounded-xl bg-brand-900 p-4 text-white">
        <p className="text-xs text-white/70">Your payment reference: put it in the transfer narration</p>
        <p className="mt-1 flex items-center gap-2 font-mono text-xl font-semibold tracking-wide">
          {data.reference}
          <button type="button" onClick={() => copy(data.reference, "Reference")} className="rounded p-1 text-gold-500 hover:bg-white/10" aria-label="Copy reference"><Copy className="h-4 w-4" /></button>
        </p>
      </div>
      {(data.bankAccounts ?? []).map((a) => (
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

      <form id="receipt-form" onSubmit={onSubmit} noValidate className="space-y-4 border-t border-line pt-5">
        <h3 className="font-semibold text-ink">Upload your receipt</h3>
        {data.openQuestion && <Notice tone="gold" title="The company asked">{data.openQuestion.question} Upload again with the answer or the right receipt.</Notice>}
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
          <label className={`flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-4 ${errors.file ? "border-red-500" : "border-line hover:border-brand-600"}`}>
            <FileUp className="h-5 w-5 text-brand-600" aria-hidden />
            <span className="text-sm text-ink">{file ? file.name : "Attach receipt (image or PDF, up to 5 MB)"}</span>
            <input type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErrors((x) => ({ ...x, file: undefined })); }} />
          </label>
          {errors.file && <p className="mt-1.5 text-xs text-red-600">{errors.file}</p>}
        </div>
        <p className="text-xs text-body">The company confirms receipts within {data.reviewDays ?? 2} working days.</p>
        <Button type="submit" variant="primary" className="w-full sm:w-auto" loading={submit.busy}>Send receipt</Button>
      </form>
    </div>
  );
}
