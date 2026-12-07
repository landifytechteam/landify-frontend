import { useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, FileText, HelpCircle, Undo2, XCircle } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel, StatusBadge } from "../../components/dashboard/ui";
import { Field, Tabs } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { Modal, ReasonDialog } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { SUBMISSION_STATES } from "../../data/statuses";
import { fullDate, fullDateTime, naira, timeAgo } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

const TABS = [
  { value: "OPEN", label: "To verify" },
  { value: "NEEDS_INFO", label: "Waiting on client" },
  { value: "VERIFIED", label: "Verified" },
  { value: "REJECTED", label: "Rejected" },
  { value: "REVERSED", label: "Reversed" },
];

/**
 * /admin/payments: manual-payment verification queue (Architecture p.12–13).
 * Oldest first; overdue flag past the review window; duplicates flagged, never auto-accepted.
 */
export default function PaymentsPage() {
  const [tab, setTab] = useState("OPEN");
  const { data, loading, error, reload } = useRequest(adminApi.getPaymentSubmissions, { status: tab });
  const refreshBadges = useRefreshBadges();
  const [openId, setOpenId] = useState(null);

  const columns = [
    {
      key: "client", header: "Client",
      render: (s) => <Stacked main={s.clientName} sub={`${s.propertyName} · ${s.instalmentLabel}`} />,
    },
    { key: "amount", header: "Amount claimed", render: (s) => <Stacked main={naira(s.amountClaimed)} sub={`Due: ${naira(s.amountDue)}`} /> },
    { key: "ref", header: "Reference", render: (s) => <span className="font-mono text-xs">{s.reference}</span> },
    {
      key: "submitted", header: "Submitted",
      render: (s) => (
        <div className="space-y-1">
          <span className="block text-sm text-ink">{timeAgo(s.submittedAt)}</span>
          {s.overdue && <StatusBadge tone="red">Past review window</StatusBadge>}
          {s.duplicate && <StatusBadge tone="red">Possible duplicate</StatusBadge>}
        </div>
      ),
    },
    { key: "status", header: "Status", render: (s) => <StateBadge states={SUBMISSION_STATES} value={s.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment verification"
        subtitle="Clients transfer to your bank account and upload a receipt. Check your bank statement, then verify, ask a question, or reject. Nothing changes a balance until you verify."
      />
      <Tabs value={tab} onChange={setTab} tabs={TABS} />
      <Panel flush>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable columns={columns} rows={data} loading={loading} minWidth={860} onRowClick={(s) => setOpenId(s.id)} empty={tab === "OPEN" ? "Nothing to verify. You're all caught up." : "Nothing here."} />
        )}
      </Panel>
      {openId && (
        <ReviewModal
          id={openId}
          onClose={() => setOpenId(null)}
          onDecided={() => {
            setOpenId(null);
            reload();
            refreshBadges();
          }}
        />
      )}
    </div>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

function ReviewModal({ id, onClose, onDecided }) {
  const toast = useToast();
  const { data: s, error, reload } = useRequest(adminApi.getPaymentSubmission, id);
  const decide = useAction((fn, ...args) => fn(...args));
  const [mode, setMode] = useState(null); // "verify" | "query" | "reject" | "reverse"
  const [checks, setChecks, checksDraft] = useDraft(`admin:payment-review:${id}:checks`, { received: false, name: false, amount: false, reference: false });
  const [form, setForm, draft] = useDraft(`admin:payment-review:${id}`, () => ({ amountReceived: "", receivedAt: today(), notes: "", question: "" }));

  const run = async (message, fn, ...args) => {
    if (await decide.run(fn, ...args)) {
      draft.clear();
      checksDraft.clear();
      toast(message);
      onDecided();
      return true;
    }
    return false;
  };

  const open = s && ["SUBMITTED", "UNDER_REVIEW"].includes(s.status);
  const allChecked = Object.values(checks).every(Boolean);

  return (
    <Modal open onClose={onClose} size="xl" title={s ? `${s.clientName} · ${s.instalmentLabel}` : "Payment receipt"} description={s ? `${s.propertyName} · reference ${s.reference}` : undefined}>
      {error && !s ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !s ? (
        <LoadingState />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: the evidence */}
          <div className="space-y-4">
            <div className="flex aspect-4/5 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-canvas p-6 text-center">
              {s.receiptUrl ? (
                <img src={s.receiptUrl} alt={`Receipt uploaded by ${s.clientName}`} className="max-h-full rounded-md object-contain" />
              ) : (
                <>
                  <FileText className="h-10 w-10 text-body" aria-hidden />
                  <p className="text-sm font-medium text-ink">{s.receiptName}</p>
                  {/* TODO (backend): GET /documents/:id/download-url gives a short-lived link to show the real file here */}
                  <p className="text-xs text-body">The receipt preview appears here once file storage is connected.</p>
                </>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                ["Amount claimed", naira(s.amountClaimed)],
                ["Amount due", naira(s.amountDue)],
                ["Date paid", fullDate(s.datePaid)],
                ["Bank paid from", s.bank],
                ["Payer name", s.payerName],
                ["Paid by someone else", s.paidByOther ? `Yes: ${s.otherName} (${s.relationship})` : "No, the client"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-body">{k}</dt>
                  <dd className="font-medium text-ink">{v}</dd>
                </div>
              ))}
              <div className="col-span-2">
                <dt className="text-body">Transaction ref / session ID</dt>
                <dd className="flex items-center gap-2 font-mono text-xs text-ink">
                  {s.transferRef}
                  <button type="button" onClick={() => navigator.clipboard?.writeText(s.transferRef)} className="rounded p-1 text-brand-600 hover:bg-brand-50" aria-label="Copy transaction reference"><Copy className="h-3.5 w-3.5" /></button>
                </dd>
              </div>
            </dl>
          </div>

          {/* Right: checklist + decision */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StateBadge states={SUBMISSION_STATES} value={s.status} />
              <span className="text-xs text-body">Submitted {fullDateTime(s.submittedAt)}</span>
            </div>
            {s.duplicateOf && (
              <Notice tone="gold" icon={AlertTriangle} title="Possible duplicate">
                This transaction reference was used on another submission. Check carefully; duplicates are never accepted automatically.
              </Notice>
            )}
            {s.overdue && <Notice tone="gold" icon={AlertTriangle} title="Past your review window">The client sees "Awaiting verification". Default steps are paused for this instalment while it's pending.</Notice>}
            {s.question && <Notice title="Your question to the client">{s.question}</Notice>}
            {s.reason && <Notice tone="gold" title="Reason given">{s.reason}</Notice>}
            {s.status === "VERIFIED" && <Notice title={`Verified: ${naira(s.amountReceived)} received ${fullDate(s.receivedAt)}`}>{s.notes || "No notes."}</Notice>}

            {open && (
              <>
                <fieldset className="rounded-xl border border-line p-4">
                  <legend className="px-1 text-sm font-semibold text-ink">Check against your bank statement</legend>
                  {[
                    ["received", "The money is on the statement"],
                    ["name", `Payer name matches (${s.payerName})`],
                    ["amount", "The amount tallies"],
                    ["reference", `Narration shows ${s.reference} or the transaction ref matches`],
                  ].map(([k, label]) => (
                    <label key={k} className="flex items-start gap-2.5 py-1.5 text-sm text-ink">
                      <input type="checkbox" checked={checks[k]} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} className="mt-0.5 h-4 w-4 accent-brand-600" />
                      {label}
                    </label>
                  ))}
                </fieldset>

                <DraftNotice draft={draft} />
                <FormError>{decide.error}</FormError>

                {mode === "verify" ? (
                  <form
                    className="space-y-3 rounded-xl bg-brand-50/60 p-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!(Number(form.amountReceived) > 0)) return;
                      run(`Verified. ${naira(Number(form.amountReceived))} added to ${s.clientName}'s plan.`, adminApi.verifySubmission, s.id, {
                        amountReceived: Number(form.amountReceived), receivedAt: new Date(form.receivedAt).toISOString(), notes: form.notes.trim(),
                      });
                    }}
                  >
                    <p className="text-xs text-body">Enter what the bank statement shows. It wins over the amount the client typed. Less than due leaves the rest owing; extra goes to the next instalment.</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Amount received (₦)" type="number" min="1" autoFocus value={form.amountReceived} onChange={(e) => setForm({ ...form, amountReceived: e.target.value })} error={form.amountReceived !== "" && !(Number(form.amountReceived) > 0) ? "Enter the amount." : undefined} />
                      <Field label="Date the money arrived" type="date" max={today()} value={form.receivedAt} onChange={(e) => setForm({ ...form, receivedAt: e.target.value })} hint="Due dates count from this date." />
                    </div>
                    <Field label="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="e.g. Statement line 14" />
                    <div className="flex gap-2">
                      <Button type="submit" variant="primary" icon={CheckCircle2} loading={decide.busy}>Confirm verification</Button>
                      <Button onClick={() => setMode(null)}>Back</Button>
                    </div>
                  </form>
                ) : mode === "query" ? (
                  <form
                    className="space-y-3 rounded-xl bg-canvas p-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (form.question.trim()) run("Question sent. The client will be notified.", adminApi.querySubmission, s.id, { question: form.question.trim() });
                    }}
                  >
                    <Field label="Your question to the client" multiline autoFocus value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} placeholder="e.g. We can't find this transfer. Can you upload the bank's debit alert?" />
                    <div className="flex gap-2">
                      <Button type="submit" variant="primary" loading={decide.busy}>Send question</Button>
                      <Button onClick={() => setMode(null)}>Back</Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <span title={allChecked ? "" : "Tick every check first"}>
                      <Button variant="primary" icon={CheckCircle2} disabled={!allChecked} onClick={() => { setForm((f) => ({ ...f, amountReceived: String(s.amountClaimed) })); setMode("verify"); }}>Verify</Button>
                    </span>
                    <Button icon={HelpCircle} onClick={() => setMode("query")}>Ask the client</Button>
                    <Button variant="danger" icon={XCircle} onClick={() => setMode("reject")}>Reject</Button>
                  </div>
                )}
              </>
            )}

            {s.status === "VERIFIED" && (
              <Button variant="danger" icon={Undo2} onClick={() => setMode("reverse")}>Reverse this payment</Button>
            )}
          </div>
        </div>
      )}

      <ReasonDialog
        open={mode === "reject"}
        onClose={() => setMode(null)}
        title="Reject this receipt?"
        description="The client sees your reason in full and can upload again."
        confirmLabel="Reject receipt"
        busy={decide.busy}
        error={decide.error}
        onConfirm={(reason) => run("Receipt rejected. The client has been told why.", adminApi.rejectSubmission, s.id, { reason })}
      />
      <ReasonDialog
        open={mode === "reverse"}
        onClose={() => setMode(null)}
        title="Reverse this verified payment?"
        description="For example, the transfer was recalled. The amount comes off the client's balance and the change is audited."
        confirmLabel="Reverse payment"
        busy={decide.busy}
        error={decide.error}
        onConfirm={(reason) => run("Payment reversed and the balance restored.", adminApi.reversePayment, s.id, { reason })}
      />
    </Modal>
  );
}
