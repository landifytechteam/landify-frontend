import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, LoadingState, Notice, PageHeader } from "../../components/dashboard/ui";
import { useToast } from "../../components/dashboard/useToast";
import { SummaryRows, WaitingCard } from "../../components/client/PlanPieces";
import { StateBadge } from "../../components/ui/StateBadge";
import { PAYMENT_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/**
 * /clients/payments/return?reference=…  The gateway sends the buyer back here
 * after checkout; we hand over to the status page for that reference.
 */
export function PaymentReturnPage() {
  const [params] = useSearchParams();
  const reference = params.get("reference") ?? params.get("trxref") ?? params.get("tx_ref");
  return <Navigate to={reference ? `/clients/payments/${encodeURIComponent(reference)}` : "/clients/payments"} replace />;
}

/**
 * /clients/payments/:paymentId (GET /client/payments/:id, by id or gateway reference)
 *   COMPLETED → the receipt, with Download (GET /client/payments/:id/receipt-url)
 *   otherwise → "Payment submitted for verification" / failed / rejected / needs info
 */
export default function PaymentStatusPage() {
  const { paymentId } = useParams();
  const { data: t, loading, error, reload } = useRequest(clientApi.getPayment, paymentId);

  const back = <Button icon={ArrowLeft} to="/clients/payments" className="h-9! text-xs!">Back to payments</Button>;
  if (error && !t) return <div className="space-y-4">{back}<ErrorState message={error} onRetry={reload} /></div>;
  if (!t) return <LoadingState label="Loading payment…" />;
  if (t.status === "COMPLETED") return <Receipt t={t} back={back} />;

  const isDeposit = t.kind === "DEPOSIT";
  const property = [t.propertyName, t.reservationRef ?? t.plotRef].filter(Boolean).join(" · ");
  const rows = (
    <SummaryRows rows={[
      { label: "Amount", value: naira(t.amount) },
      { label: "Property", value: property },
      { label: "Payment reference", value: t.reference },
      { label: "Payment method", value: t.methodLabel ?? (t.method === "CARD" ? "Card" : "Bank transfer") },
      { label: "Submitted on", value: t.submittedAt ? fullDate(t.submittedAt) : "–" },
    ]} />
  );

  if (["FAILED", "REJECTED", "REVERSED", "NEEDS_INFO"].includes(t.status)) {
    const needsInfo = t.status === "NEEDS_INFO";
    return (
      <div className="space-y-6">
        <PageHeader title={needsInfo ? "The company has a question" : t.status === "FAILED" ? "Payment failed" : t.status === "REVERSED" ? "Payment reversed" : "Payment rejected"} subtitle={property} />
        {back}
        <section className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-line bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-3"><StateBadge states={PAYMENT_STATES} value={t.status} /></div>
          <Notice tone="gold" title={needsInfo ? "Question from the company" : "What happened"}>
            {t.question || t.reason || (t.status === "FAILED" ? "The payment didn't go through. No money was applied to your balance." : "See Payments for details.")}
          </Notice>
          {rows}
          {t.instalmentId && <Button variant="primary" to={`/clients/pay/${t.instalmentId}`}>{needsInfo ? "Reply with a new receipt" : "Try again"}</Button>}
        </section>
      </div>
    );
  }

  // PROCESSING
  return (
    <div className="space-y-6">
      <PageHeader title={isDeposit ? "Deposit submitted" : "Payment processing"} subtitle={isDeposit ? "Your deposit is awaiting payment verification." : "Your payment is being securely verified."} />
      <WaitingCard
        title="Payment submitted for verification"
        badge={<StateBadge states={PAYMENT_STATES} value={t.status} />}
        footer={
          <>
            {rows}
            <div className="mx-auto mt-6 flex max-w-md flex-col gap-3 border-t border-line pt-6">
              {isDeposit ? <Button variant="primary" to="/clients/properties">Back to properties</Button> : <Button variant="primary" to="/clients/payments">Track in payment history</Button>}
              <Button to="/clients">Back to dashboard</Button>
              <Button variant="ghost" loading={loading} onClick={reload}>Check again</Button>
            </div>
          </>
        }
      >
        Your payment is being checked. Please don't pay again while this transaction is processing.
      </WaitingCard>
      <div className="mx-auto max-w-3xl rounded-xl bg-brand-50 px-6 py-5">
        <p className="font-semibold text-brand-600">Your payment record is safe.</p>
        <p className="mt-1 text-sm text-body">
          {isDeposit ? "Your deposit is not yet confirmed. Your Flex Plan will activate after verification; please do not pay again." : "A receipt is available once payment is confirmed. Pending payments do not reduce your outstanding balance."}
        </p>
      </div>
    </div>
  );
}

function Receipt({ t, back }) {
  const toast = useToast();
  const { user } = useAuth();
  const download = useAction(clientApi.getReceiptUrl);
  const when = t.confirmedAt ?? t.date;

  const onDownload = async () => {
    const res = await download.run(t.id);
    if (res?.url) window.open(res.url, "_blank", "noopener");
    else if (res) toast("The server didn't return a download link.", "error");
    else toast(download.lastError() ?? "Couldn't download the receipt.", "error");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">Payment receipt</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "Payments", to: "/clients/payments" }, { label: `Receipt · ${fullDate(when)}` }]} /></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {back}
        <Button variant="primary" icon={Download} loading={download.busy} onClick={onDownload} className="h-9! text-xs!">Download receipt</Button>
      </div>
      <article className="mx-auto max-w-3xl rounded-2xl border border-line bg-white p-6 sm:p-8">
        <header className="flex items-center justify-between gap-4 border-b border-line pb-5">
          <p className="text-2xl font-semibold text-brand-600">Landify</p>
          <p className="text-xs font-semibold uppercase tracking-wide text-body">Payment receipt</p>
        </header>
        <h2 className="mt-6 text-2xl font-semibold text-ink">Payment confirmed</h2>
        <p className="mt-3 text-4xl font-semibold text-brand-600">{naira(t.amount)}</p>
        <p className="mt-2 text-sm text-body">Received on {fullDate(when)}</p>
        <SummaryRows className="mt-6" rows={[
          { label: "Paid by", value: t.payerName ?? user?.fullName },
          { label: "Property", value: [t.propertyName, t.plotRef].filter(Boolean).join(" · ") },
          { label: "Payment type", value: t.typeLabel ?? (t.kind === "DEPOSIT" ? "Initial deposit" : t.instalmentLabel) },
          { label: "Payment method", value: t.methodLabel ?? (t.method === "CARD" ? "Card" : "Bank transfer") },
          { label: "Transaction reference", value: t.reference },
          { label: "Status", value: <span className="text-brand-600">Completed</span> },
        ]} />
        <footer className="mt-6 border-t border-line pt-5">
          <p className="text-sm font-medium text-brand-600">{t.kind === "OUTRIGHT" ? "Your payment has been applied to your purchase." : "Your payment has been applied to your Flex Plan balance."}</p>
          <p className="mt-2 text-xs text-body">This receipt confirms payment, not property ownership.</p>
        </footer>
      </article>
    </div>
  );
}
