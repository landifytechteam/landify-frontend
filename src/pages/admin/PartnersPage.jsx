import { useState } from "react";
import { CheckCircle2, CircleHelp, MailPlus, XCircle } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { Button, ErrorState, FormError, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Tabs } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { Modal, ReasonDialog } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { MEMBERSHIP_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";
import { isEmail } from "../../utils/validation";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

/** ok: true (passed) · false (failed) · null (Landify hasn't checked it, or the server doesn't say) */
function Check({ ok, label }) {
  const Icon = ok ? CheckCircle2 : ok === false ? XCircle : CircleHelp;
  const tone = ok ? "text-brand-600" : ok === false ? "text-red-700" : "text-body";
  return (
    <span className={`flex items-center gap-1.5 text-xs ${tone}`}>
      <Icon className="h-4 w-4" aria-hidden /> {label}
      <span className="sr-only">{ok ? "passed" : ok === false ? "failed" : "not checked"}</span>
    </span>
  );
}

/** /admin/partners: applications (with onboarding checks), active and suspended partners, invites. */
export default function PartnersPage() {
  const toast = useToast();
  const refreshBadges = useRefreshBadges();
  const [status, setStatus] = useState("APPLIED");
  const { data, loading, error, reload } = useRequest(adminApi.getPartners, { status });
  const act = useAction((fn, ...args) => fn(...args));
  const [suspending, setSuspending] = useState(null);
  const [inviting, setInviting] = useState(false);

  const run = async (message, fn, ...args) => {
    if (await act.run(fn, ...args)) {
      toast(message);
      reload();
      refreshBadges();
      return true;
    }
    toast(act.lastError() ?? "That didn't work.", "error");
    return false;
  };

  const columns = [
    { key: "who", header: "Partner", render: (p) => <Stacked main={p.fullName} sub={[p.email, p.phone].filter(Boolean).join(" · ")} /> },
    { key: "status", header: "Status", render: (p) => <StateBadge states={MEMBERSHIP_STATES} value={p.status} /> },
    {
      key: "checks", header: "Onboarding checks",
      render: (p) => (
        <div className="space-y-1">
          <Check
            ok={p.checks.bankNameMatch}
            label={p.checks.bankNameMatch == null ? "Payout name not checked" : `Payout name ${p.checks.bankNameMatch ? "matches" : "doesn't match"}${p.accountName ? ` (${p.accountName})` : ""}`}
          />
          <Check
            ok={p.checks.idVerified}
            label={p.checks.idVerified == null ? "ID not checked" : `${p.idType || "ID"} ${p.checks.idVerified ? "verified" : "not verified"}`}
          />
        </div>
      ),
    },
    { key: "sales", header: "Clients · sales", render: (p) => <Stacked strong={false} main={`${p.clients} clients · ${p.sales} sales`} sub={p.commissionEarned ? `${naira(p.commissionEarned)} commission` : (p.appliedAt ? `Applied ${fullDate(p.appliedAt)}` : "")} /> },
    {
      key: "actions", header: <span className="sr-only">Actions</span>,
      render: (p) => (
        <div className="flex flex-wrap gap-2">
          {p.status === "APPLIED" && (
            <span title={p.checks.bankNameMatch === false || p.checks.idVerified === false ? "Some checks failed. Approve only if you've confirmed them another way." : ""}>
              <Button variant="primary" className="h-9! px-3! text-xs!" onClick={() => run(`${p.fullName} approved. Their referral links are now active.`, adminApi.approvePartner, p.id)}>Approve</Button>
            </span>
          )}
          {p.status === "ACTIVE" && <Button variant="danger" className="h-9! px-3! text-xs!" onClick={() => setSuspending(p)}>Suspend</Button>}
          {p.status === "SUSPENDED" && <Button className="h-9! px-3! text-xs!" onClick={() => run(`${p.fullName} reactivated.`, adminApi.setPartnerStatus, p.id, { status: "ACTIVE" })}>Reactivate</Button>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales partners"
        subtitle="Partners apply to sell for your company. Check their payout account and ID, then approve. Partners only ever read listings; they never edit them or see receipts."
        actions={<Button variant="primary" icon={MailPlus} onClick={() => setInviting(true)}>Invite partner</Button>}
      />
      <Tabs value={status} onChange={setStatus} tabs={MEMBERSHIP_STATES.map((s) => ({ value: s.value, label: s.value === "APPLIED" ? "Applications" : s.label }))} />
      <Panel flush>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable columns={columns} rows={data} loading={loading} minWidth={980} empty={status === "APPLIED" ? "No applications waiting." : "No partners here."} />
        )}
      </Panel>
      <ReasonDialog
        open={Boolean(suspending)}
        onClose={() => setSuspending(null)}
        title={`Suspend ${suspending?.fullName ?? ""}?`}
        description="They can't share links or earn new commission until you reactivate them. Their existing clients stay assigned."
        confirmLabel="Suspend partner"
        busy={act.busy}
        error={act.error}
        onConfirm={(reason) => run(`${suspending.fullName} suspended.`, adminApi.setPartnerStatus, suspending.id, { status: "SUSPENDED", reason })}
      />
      <InviteModal open={inviting} onClose={() => setInviting(false)} />
    </div>
  );
}

function InviteModal({ open, onClose }) {
  const toast = useToast();
  const invite = useAction(adminApi.invitePartner);
  const [form, setForm, draft] = useDraft("admin:invite-partner", { fullName: "", email: "" });
  const [touched, setTouched] = useState(false);
  // Closing keeps what was typed; only a sent invite clears it
  const close = () => {
    setTouched(false);
    invite.clearError();
    onClose();
  };
  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!form.fullName.trim() || !isEmail(form.email)) return;
    const res = await invite.run({ fullName: form.fullName.trim(), email: form.email.trim() });
    if (res) {
      toast(`Invitation sent to ${form.email}. It expires on ${fullDate(res.expiresAt)}.`);
      draft.discard();
      close();
    }
  };
  return (
    <Modal open={open} onClose={close} title="Invite a sales partner" description="The invite works once, only for this email, and expires. If they already have a Landify account, the partner role is added to it.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <DraftNotice draft={draft} />
        <FormError>{invite.error}</FormError>
        <Field label="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} error={touched && !form.fullName.trim() ? "Enter their name." : undefined} />
        <Field label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={touched && !isEmail(form.email) ? "Enter a valid email." : undefined} />
        <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" loading={invite.busy}>Send invite</Button>
        </div>
      </form>
    </Modal>
  );
}
