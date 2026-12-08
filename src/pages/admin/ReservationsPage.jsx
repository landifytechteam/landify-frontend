import { useState } from "react";
import { CircleCheck, CircleX, Clock } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button, DetailList, ErrorState, FormError, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Tabs } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { Modal, ReasonDialog } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { KYC_STATES, RESERVATION_STATES } from "../../data/statuses";
import { fullDateTime, naira, timeAgo } from "../../utils/format";

const TABS = [
  { value: "PENDING_CONFIRMATION", label: "To confirm" },
  { value: "CONFIRMED", label: "Awaiting payment" },
  { value: "CONVERTED", label: "Plan started" },
  { value: "", label: "All" },
];

/** "Due in 5 h" / "Overdue" for a deadline. */
function timeLeft(date) {
  if (!date) return null;
  const ms = new Date(date) - Date.now();
  if (ms <= 0) return "Time's up";
  const h = Math.floor(ms / 3_600_000);
  return h >= 48 ? `${Math.floor(h / 24)} days left` : h >= 1 ? `${h} h left` : `${Math.max(1, Math.floor(ms / 60_000))} min left`;
}

/**
 * /admin/reservations (agreed 7 Dec 2026, docs/reservation-workflow.html).
 * A verified buyer's request holds the plots; the company confirms within 48 h
 * (assigning plot numbers) or declines with a reason. Confirming creates the plan
 * and the deposit instalment; the buyer then has 7 days to pay. Deposits are
 * verified on Payment verification, which starts the plan.
 */
export default function ReservationsPage() {
  const [status, setStatus] = useState("PENDING_CONFIRMATION");
  const { data, loading, error, reload } = useRequest(adminApi.getReservations, { status });
  const [openId, setOpenId] = useState(null);
  const open = data?.find((r) => r.id === openId);

  return (
    <div className="space-y-6">
      <PageHeader title="Reservations" subtitle="Buyers' requests hold the plots for 48 hours. Confirm and assign plot numbers, or decline with a reason. Unanswered requests expire and the plots go back on sale." />
      <Tabs value={status} onChange={setStatus} tabs={TABS} />
      <Panel flush>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable
            rows={data}
            loading={loading}
            minWidth={880}
            onRowClick={(r) => setOpenId(r.id)}
            empty={status === "PENDING_CONFIRMATION" ? "No requests waiting. New reservation requests appear here." : "Nothing here."}
            columns={[
              { key: "client", header: "Buyer", render: (r) => <Stacked main={r.clientName} sub={r.clientEmail || r.clientPhone} /> },
              { key: "property", header: "Property", render: (r) => <Stacked main={r.property.name} sub={r.reference} /> },
              { key: "plots", header: "Plots", render: (r) => (r.plotNumbers.length ? r.plotNumbers.join(", ") : r.plotsCount) },
              { key: "option", header: "Payment", render: (r) => <Stacked main={r.paymentOption === "OUTRIGHT" ? "Outright" : `${r.durationMonths} months`} sub={naira(r.amounts.total)} /> },
              { key: "when", header: "Requested", render: (r) => timeAgo(r.submittedAt) },
              {
                key: "deadline",
                header: "Deadline",
                render: (r) => {
                  const due = r.status === "PENDING_CONFIRMATION" ? r.respondBy : r.status === "CONFIRMED" ? r.depositDueBy : null;
                  return due ? <span className="inline-flex items-center gap-1 text-xs text-[#8a6a10]"><Clock className="h-3.5 w-3.5" aria-hidden />{timeLeft(due)}</span> : "–";
                },
              },
              { key: "status", header: "Status", render: (r) => <StateBadge states={RESERVATION_STATES} value={r.status} /> },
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
  const confirm = useAction(adminApi.confirmReservation);
  const decline = useAction(adminApi.declineReservation);
  const [plots, setPlots] = useState(() => Array.from({ length: r.plotsCount }, (_, i) => r.plotNumbers[i] ?? ""));
  const [touched, setTouched] = useState(false);
  const [declining, setDeclining] = useState(false);
  const pending = r.status === "PENDING_CONFIRMATION";
  const outright = r.paymentOption === "OUTRIGHT";
  const a = r.amounts;

  const trimmed = plots.map((x) => x.trim());
  const dupes = trimmed.filter((x, i) => x && trimmed.indexOf(x) !== i);
  const plotError = (i) => (!touched ? undefined : !trimmed[i] ? "Enter the plot number." : dupes.includes(trimmed[i]) ? "Used twice." : undefined);

  const onConfirm = async () => {
    setTouched(true);
    if (trimmed.some((x) => !x) || dupes.length) return;
    if (await confirm.run(r.id, { plotNumbers: trimmed })) {
      toast(`Confirmed. ${r.clientName} has 7 days to pay ${outright ? "in full" : "the deposit"}.`);
      onDone();
    }
  };

  return (
    <>
      <Modal open={!declining} onClose={onClose} size="lg" title={`${r.clientName}: ${r.property.name}`} description={`${r.reference} · requested ${r.submittedAt ? fullDateTime(r.submittedAt) : "–"}`}>
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StateBadge states={RESERVATION_STATES} value={r.status} />
            {r.clientKyc && <StateBadge states={KYC_STATES} value={r.clientKyc === "APPROVED" ? "VERIFIED" : r.clientKyc} />}
          </div>
          <DetailList
            items={[
              { label: "Plots", value: String(r.plotsCount) },
              { label: "Payment option", value: outright ? "Outright purchase" : `${r.durationMonths}-month instalment plan` },
              { label: "Total", value: naira(a.total) },
              { label: outright ? "Due within 7 days of confirming" : "Deposit, due within 7 days of confirming", value: naira(outright ? a.total : a.deposit) },
              !outright && { label: "Monthly", value: a.lastMonthly && a.lastMonthly !== a.monthly ? `${naira(a.monthly)} × ${r.durationMonths - 1}, then ${naira(a.lastMonthly)}` : `${naira(a.monthly)} × ${r.durationMonths}` },
              { label: "Phone", value: r.clientPhone || "–" },
              { label: "Next of kin", value: r.nextOfKin ? [r.nextOfKin.name, r.nextOfKin.relationship, r.nextOfKin.phone].filter(Boolean).join(" · ") : "–", wide: true },
              { label: "Occupation", value: r.occupation || "–" },
              { label: "Sales partner", value: r.partnerName ?? "None. You can assign one on Clients." },
              r.notes && { label: "Buyer's note", value: r.notes, wide: true },
              r.declineReason && { label: "Decline reason", value: r.declineReason, wide: true },
              r.depositDueBy && { label: "Payment due by", value: fullDateTime(r.depositDueBy) },
            ].filter(Boolean)}
          />

          {pending && (
            <>
              {r.respondBy && <Notice tone="gold" icon={Clock} title={`Answer by ${fullDateTime(r.respondBy)}`}>If you don't, the request expires and the plots go back on sale.</Notice>}
              <div>
                <p className="text-sm font-semibold text-ink">Assign plot numbers</p>
                <p className="text-xs text-body">One for each plot the buyer asked for.{r.freePlotNumbers.length ? " Suggestions are the plots still free." : ""}</p>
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
              </div>
              <FormError>{confirm.error}</FormError>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" icon={CircleCheck} loading={confirm.busy} onClick={onConfirm}>Confirm reservation</Button>
                <Button variant="danger" icon={CircleX} onClick={() => setDeclining(true)}>Decline</Button>
              </div>
              <p className="text-xs text-body">Confirming creates the buyer's plan with the amounts above. You verify the payment on Payment verification; that starts the plan{r.partnerName ? " and credits the sales partner" : ""}.</p>
            </>
          )}
          {r.status === "CONFIRMED" && <p className="text-sm text-body">Waiting for the buyer's {outright ? "payment" : "deposit"}. Their receipt will appear on Payment verification.</p>}
          {r.status === "CONVERTED" && (
            <Notice title="Documents to send">{outright ? "Send the deed of assignment." : "Send the contract agreement now, and the deed of assignment once the last instalment is verified."}</Notice>
          )}
        </div>
      </Modal>
      <ReasonDialog
        open={declining}
        onClose={() => setDeclining(false)}
        title={`Decline ${r.clientName}'s reservation?`}
        description="The buyer sees your reason, and the plots go back on sale straight away."
        draftKey={`admin:decline-reservation:${r.id}`}
        busy={decline.busy}
        error={decline.error}
        confirmLabel="Decline reservation"
        onConfirm={async (reason) => {
          const ok = await decline.run(r.id, { reason });
          if (ok) { toast("Reservation declined. The plots are back on sale."); onDone(); }
          return ok;
        }}
      />
    </>
  );
}
