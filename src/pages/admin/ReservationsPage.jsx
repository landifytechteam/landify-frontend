import { useState } from "react";
import { Clock, MapPinned } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button, DetailList, ErrorState, FormError, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Tabs } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { Modal } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { KYC_STATES, PAYMENT_STATES, RESERVATION_STATES } from "../../data/statuses";
import { fullDateTime, naira, timeAgo } from "../../utils/format";

const TABS = [
  { value: "AWAITING_PAYMENT", label: "Awaiting payment" },
  { value: "CONVERTED", label: "Paid, plan started" },
  { value: "EXPIRED", label: "Expired" },
  { value: "", label: "All" },
];

/** "5 days left" / "Time's up" for a deadline. */
function timeLeft(date) {
  if (!date) return null;
  const ms = new Date(date) - Date.now();
  if (ms <= 0) return "Time's up";
  const h = Math.floor(ms / 3_600_000);
  return h >= 48 ? `${Math.floor(h / 24)} days left` : h >= 1 ? `${h} h left` : `${Math.max(1, Math.floor(ms / 60_000))} min left`;
}

/**
 * /admin/reservations: buyers' purchases (manual payments, agreed 8 Dec 2026).
 * There's nothing to confirm: choosing a plan holds the plots for 7 days and shows the
 * buyer this property's bank accounts. Receipts are verified on Payment verification;
 * the first verified payment (deposit or full price) starts the plan. The company can
 * assign plot numbers here at any time.
 */
export default function ReservationsPage() {
  const [status, setStatus] = useState("AWAITING_PAYMENT");
  const { data, loading, error, reload } = useRequest(adminApi.getReservations, { status });
  const [openId, setOpenId] = useState(null);
  const open = data?.find((r) => r.id === openId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reservations"
        subtitle="Buyers who chose a plan. Their plots are held for 7 days while they pay into your property's account. Verify their receipts on Payment verification."
        actions={<Button to="/admin/payments">Payment verification</Button>}
      />
      <Tabs value={status} onChange={setStatus} tabs={TABS} />
      <Panel flush>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable
            rows={data}
            loading={loading}
            minWidth={900}
            onRowClick={(r) => setOpenId(r.id)}
            empty={status === "AWAITING_PAYMENT" ? "No buyers waiting to pay." : "Nothing here."}
            columns={[
              { key: "client", header: "Buyer", render: (r) => <Stacked main={r.clientName} sub={r.clientEmail || r.clientPhone} /> },
              { key: "property", header: "Property", render: (r) => <Stacked main={r.property.name} sub={r.reference} /> },
              { key: "plots", header: "Plots", render: (r) => (r.plotNumbers.length ? r.plotNumbers.join(", ") : `${r.plotsCount} (not assigned)`) },
              { key: "plan", header: "Plan", render: (r) => <Stacked main={r.paymentOption === "OUTRIGHT" ? "Outright" : `${r.durationMonths} months`} sub={naira(r.amounts.total)} /> },
              { key: "receipt", header: "Receipt", render: (r) => (r.latestSubmission ? <StateBadge states={PAYMENT_STATES} value={r.latestSubmission.status} /> : <span className="text-xs text-body">None yet</span>) },
              { key: "when", header: "Chosen", render: (r) => timeAgo(r.submittedAt) },
              {
                key: "deadline",
                header: "Pay by",
                render: (r) => (r.status === "AWAITING_PAYMENT" && r.depositDueBy ? <span className="inline-flex items-center gap-1 text-xs text-[#8a6a10]"><Clock className="h-3.5 w-3.5" aria-hidden />{timeLeft(r.depositDueBy)}</span> : <StateBadge states={RESERVATION_STATES} value={r.status} />),
              },
            ]}
          />
        )}
      </Panel>
      {open && <ReservationModal r={open} onClose={() => setOpenId(null)} onDone={() => { setOpenId(null); reload(); }} />}
    </div>
  );
}

function ReservationModal({ r, onClose, onDone }) {
  const toast = useToast();
  const assign = useAction(adminApi.assignPlotNumbers);
  const [plots, setPlots] = useState(() => Array.from({ length: r.plotsCount }, (_, i) => r.plotNumbers[i] ?? ""));
  const [touched, setTouched] = useState(false);
  const outright = r.paymentOption === "OUTRIGHT";
  const a = r.amounts;
  const sub = r.latestSubmission;
  const closed = r.status === "EXPIRED" || r.status === "CANCELLED";

  const trimmed = plots.map((x) => x.trim());
  const dupes = trimmed.filter((x, i) => x && trimmed.indexOf(x) !== i);
  const plotError = (i) => (!touched ? undefined : !trimmed[i] ? "Enter the plot number." : dupes.includes(trimmed[i]) ? "Used twice." : undefined);

  const onAssign = async () => {
    setTouched(true);
    if (trimmed.some((x) => !x) || dupes.length) return;
    if (await assign.run(r.id, { plotNumbers: trimmed })) {
      toast(`Plot numbers saved. ${r.clientName} will see them.`);
      onDone();
    }
  };

  return (
    <Modal open onClose={onClose} size="lg" title={`${r.clientName}: ${r.property.name}`} description={`${r.reference} · chosen ${r.submittedAt ? fullDateTime(r.submittedAt) : "–"}`}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge states={RESERVATION_STATES} value={r.status} />
          {r.clientKyc && <StateBadge states={KYC_STATES} value={r.clientKyc === "APPROVED" ? "VERIFIED" : r.clientKyc} />}
        </div>
        <DetailList
          items={[
            { label: "Plots", value: String(r.plotsCount) },
            { label: "Plan", value: outright ? "Outright payment" : `${r.durationMonths}-month instalment plan` },
            { label: "Total price", value: naira(a.total) },
            { label: outright ? "Due within 7 days" : "Initial deposit, due within 7 days", value: naira(outright ? a.total : a.deposit) },
            r.depositDueBy && r.status === "AWAITING_PAYMENT" && { label: "Plots held until", value: fullDateTime(r.depositDueBy) },
            { label: "Phone", value: r.clientPhone || "–" },
            { label: "Next of kin", value: r.nextOfKin ? [r.nextOfKin.name, r.nextOfKin.relationship, r.nextOfKin.phone].filter(Boolean).join(" · ") : "–", wide: true },
            { label: "Occupation", value: r.occupation || "–" },
            { label: "Sales partner", value: r.partnerName ?? "None. You can assign one on Clients." },
            r.notes && { label: "Buyer's note", value: r.notes, wide: true },
          ].filter(Boolean)}
        />

        {r.status === "AWAITING_PAYMENT" && (
          sub?.status === "PROCESSING" ? (
            <Notice tone="gold" title={`Receipt for ${naira(sub.amount)} waiting for you`}>Check it against your bank statement on Payment verification. Verifying it starts the buyer's plan.</Notice>
          ) : (
            <p className="text-sm text-body">No receipt to check yet. The buyer has until the deadline to pay and upload one.</p>
          )
        )}
        {r.status === "AWAITING_PAYMENT" && sub?.status === "PROCESSING" && <Button variant="primary" to="/admin/payments">Go to Payment verification</Button>}
        {r.status === "CONVERTED" && (
          <Notice title="Documents to send">{outright ? "Send the deed of assignment." : "Send the contract agreement now, and the deed of assignment once the balance is fully paid."}</Notice>
        )}

        {!closed && (
          <div className="border-t border-line pt-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink"><MapPinned className="h-4 w-4 text-brand-600" aria-hidden />Plot numbers</p>
            <p className="text-xs text-body">One for each plot. You can assign them now or after the payment is verified.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {plots.map((v, i) => (
                <Field
                  key={i}
                  label={`Plot ${i + 1}`}
                  value={v}
                  list={r.freePlotNumbers.length ? "free-plots" : undefined}
                  onChange={(e) => setPlots((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))}
                  error={plotError(i)}
                  placeholder="e.g. A-12"
                />
              ))}
            </div>
            {r.freePlotNumbers.length > 0 && <datalist id="free-plots">{r.freePlotNumbers.map((n) => <option key={n} value={n} />)}</datalist>}
            <FormError>{assign.error}</FormError>
            <Button className="mt-3" loading={assign.busy} onClick={onAssign}>Save plot numbers</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
