import { Clock3, RefreshCw, ShieldAlert } from "lucide-react";
import { useCompanyApproval, approvalMessage } from "../../context/admin/companyApproval";
import { Button, Notice } from "../dashboard/ui";

/** Banner above every Company Admin page while the company isn't approved. */
export function ApprovalBanner() {
  const approval = useCompanyApproval();
  if (approval.canList || approval.status === "LOADING" || approval.status === "NO_COMPANY") return null;
  const { title, body } = approvalMessage(approval);
  const rejected = approval.status === "REJECTED";
  return (
    <Notice tone="gold" icon={rejected ? ShieldAlert : Clock3} title={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>{body}</span>
        {!rejected && <Button icon={RefreshCw} onClick={approval.reload} className="h-9! text-xs!">Check again</Button>}
      </div>
    </Notice>
  );
}

/** Shown instead of a listing form or button while listing is blocked. */
export function ListingBlocked() {
  const approval = useCompanyApproval();
  const { title, body } = approvalMessage(approval);
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-line bg-white px-6 py-10 text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#f6ecc9]">
        {approval.status === "REJECTED" ? <ShieldAlert className="h-7 w-7 text-[#8a6a10]" aria-hidden /> : <Clock3 className="h-7 w-7 text-[#8a6a10]" aria-hidden />}
      </span>
      <h2 className="mt-5 text-2xl font-semibold text-ink">{title}</h2>
      {body && <p className="mx-auto mt-3 max-w-lg text-sm text-body">{body}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {approval.status === "NO_COMPANY" ? <Button variant="primary" to="/admin/onboarding">Set up company</Button> : <Button to="/admin/properties">Back to properties</Button>}
        {approval.status !== "REJECTED" && approval.status !== "NO_COMPANY" && <Button icon={RefreshCw} onClick={approval.reload}>Check again</Button>}
      </div>
    </div>
  );
}
