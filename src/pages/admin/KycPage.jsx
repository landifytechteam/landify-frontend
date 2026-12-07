import { useState } from "react";
import { FileText, ShieldCheck, ShieldX } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { Button, DetailList, ErrorState, FormError, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Tabs } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { Modal } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { KYC_STATES } from "../../data/statuses";
import { fullDate, timeAgo } from "../../utils/format";

/** /admin/kyc: identity checks the automatic provider couldn't settle, for the admin to review. */
export default function KycPage() {
  const [status, setStatus] = useState("PENDING");
  const { data, loading, error, reload } = useRequest(adminApi.getKycQueue, { status });
  const [openId, setOpenId] = useState(null);
  const open = data?.find((k) => k.id === openId);
  const refreshBadges = useRefreshBadges();

  return (
    <div className="space-y-6">
      <PageHeader title="KYC reviews" subtitle="Clients verify their identity when they reserve a plot. The automatic check runs first; anything it flags comes here. Repeated failures restrict the account." />
      <Tabs value={status} onChange={setStatus} tabs={[{ value: "PENDING", label: "To review" }, { value: "FAILED", label: "Failed" }, { value: "RESTRICTED", label: "Restricted" }, { value: "VERIFIED", label: "Verified" }]} />
      <Panel flush>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable
            rows={data}
            loading={loading}
            minWidth={760}
            onRowClick={(k) => setOpenId(k.id)}
            empty="Nothing here."
            columns={[
              { key: "client", header: "Client", render: (k) => <Stacked main={k.clientName} sub={k.clientEmail} /> },
              { key: "id", header: "ID type", render: (k) => k.idType },
              { key: "auto", header: "Automatic check", render: (k) => <span className="text-xs text-body">{k.autoCheck}</span> },
              { key: "flags", header: "Failed attempts", render: (k) => k.flags },
              { key: "when", header: "Submitted", render: (k) => timeAgo(k.submittedAt) },
              { key: "status", header: "Status", render: (k) => <StateBadge states={KYC_STATES} value={k.status} /> },
            ]}
          />
        )}
      </Panel>
      {open && <ReviewModal kyc={open} onClose={() => setOpenId(null)} onDone={() => { setOpenId(null); reload(); refreshBadges(); }} />}
    </div>
  );
}

function ReviewModal({ kyc: k, onClose, onDone }) {
  const toast = useToast();
  const review = useAction(adminApi.reviewKyc);
  const [notes, setNotes] = useState("");
  const [touched, setTouched] = useState(false);

  const decide = async (decision) => {
    setTouched(true);
    if (decision === "reject" && !notes.trim()) return;
    const res = await review.run(k.id, { decision, notes: notes.trim() });
    if (res) {
      toast(decision === "approve" ? `${k.clientName} is verified and can reserve plots.` : res.status === "RESTRICTED" ? `${k.clientName}'s account is now restricted.` : `Sent back to ${k.clientName} to retry.`);
      onDone();
    }
  };

  return (
    <Modal open onClose={onClose} size="lg" title={`Identity check: ${k.clientName}`} description="KYC files are private: only you and the client can open them.">
      <div className="space-y-5">
        <DetailList
          items={[
            { label: "ID type", value: k.idType },
            { label: "ID number", value: k.idNumber },
            { label: "Date of birth", value: k.dateOfBirth ? fullDate(k.dateOfBirth) : "–" },
            { label: "Failed attempts so far", value: String(k.flags) },
            { label: "Address", value: k.address, wide: true },
            { label: "Automatic check", value: k.autoCheck, wide: true },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {[["ID document", k.idDocumentName], ["Selfie", k.selfieName]].map(([label, name]) => (
            <div key={label} className="flex items-center gap-3 rounded-lg border border-line p-3">
              <FileText className="h-5 w-5 text-body" aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{label}</p>
                <p className="truncate text-xs text-body">{name ?? "Not provided"}</p>
              </div>
            </div>
          ))}
        </div>
        {k.notes && <Notice tone="gold" title="Earlier notes">{k.notes}</Notice>}
        {k.status === "PENDING" && (
          <>
            <Field label="Notes for the client (required to reject)" multiline value={notes} onChange={(e) => setNotes(e.target.value)} error={touched && !notes.trim() ? "Tell the client what to fix." : undefined} placeholder="e.g. The selfie is blurry. Retake it in good light." />
            <FormError>{review.error}</FormError>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={ShieldCheck} loading={review.busy} onClick={() => decide("approve")}>Approve</Button>
              <Button variant="danger" icon={ShieldX} loading={review.busy} onClick={() => decide("reject")}>Fail, client retries</Button>
            </div>
            <p className="text-xs text-body">How many failures restrict an account is set in Company settings (open item 6 decides the platform default).</p>
          </>
        )}
      </div>
    </Modal>
  );
}
