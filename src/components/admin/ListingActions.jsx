import { useState } from "react";
import { Archive, Eye, FlaskConical, Send, Trash2, Undo2 } from "lucide-react";
import { useAction } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button } from "../dashboard/ui";
import { ReasonDialog } from "../dashboard/Modal";
import { useToast } from "../dashboard/useToast";
import { useCompanyApproval, approvalMessage } from "../../context/admin/companyApproval";

/**
 * The lifecycle buttons a listing allows in its current state (Architecture p.9):
 *   Draft / Changes requested → Submit for approval
 *   Pending approval          → Withdraw (before review starts)
 *   Approved                  → Publish, Archive
 *   Published                 → Archive
 *   Remove                    → only while no client has paid a deposit (PRD 6.1)
 * `onChanged(property)` runs after a successful change.
 * A button only shows if adminApi has that function: the live backend has no
 * submit/withdraw/publish/archive routes yet, so live listings get Remove only.
 */
export function ListingActions({ property: p, onChanged, compact = false }) {
  const toast = useToast();
  const [archiving, setArchiving] = useState(false);
  const act = useAction((fn, ...args) => fn(...args));
  const size = compact ? "h-9! px-3! text-xs!" : "";
  // Submitting and publishing are listing: blocked until Landify approves the company
  const approval = useCompanyApproval();
  const blocked = !approval.canList;
  const blockedTitle = blocked ? approvalMessage(approval).title : undefined;

  const run = async (label, fn, ...args) => {
    const result = await act.run(fn, ...args);
    if (result) {
      toast(label);
      onChanged?.(result === true ? null : result);
    } else toast(act.lastError() ?? "That didn't work. Try again.", "error");
    return Boolean(result);
  };

  const remove = () => {
    if (window.confirm(`Remove "${p.name}" permanently? This can't be undone.`)) run(`"${p.name}" removed.`, adminApi.removeProperty, p.id);
  };

  const state = p.lifecycleState;
  return (
    <div className="flex flex-wrap gap-2">
      {["DRAFT", "REJECTED"].includes(state) && adminApi.submitProperty && (
        <span title={blockedTitle}>
          <Button variant="primary" icon={Send} className={size} loading={act.busy} disabled={blocked} onClick={() => run("Submitted to Landify for approval.", adminApi.submitProperty, p.id)}>
            {state === "REJECTED" ? "Resubmit" : "Submit for approval"}
          </Button>
        </span>
      )}
      {state === "PENDING_APPROVAL" && adminApi.withdrawProperty && (
        <Button icon={Undo2} className={size} loading={act.busy} onClick={() => run("Withdrawn. It's a draft again.", adminApi.withdrawProperty, p.id)}>
          Withdraw
        </Button>
      )}
      {state === "APPROVED" && adminApi.publishProperty && (
        <span title={blockedTitle}>
          <Button variant="primary" icon={Eye} className={size} loading={act.busy} disabled={blocked} onClick={() => run(`"${p.name}" is live on landify.com.`, adminApi.publishProperty, p.id)}>
            Publish
          </Button>
        </span>
      )}
      {["APPROVED", "PUBLISHED"].includes(state) && adminApi.archiveProperty && (
        <Button icon={Archive} className={size} onClick={() => setArchiving(true)}>Archive</Button>
      )}
      {state !== "PENDING_APPROVAL" && state !== "ARCHIVED" && (
        // Disabled actions explain why in a tooltip (p.17)
        <span title={p.hasDeposit ? "Can't remove: a client has paid a deposit. Archive it instead." : "Remove this listing"}>
          <Button variant="danger" icon={Trash2} className={size} disabled={p.hasDeposit} onClick={remove}>Remove</Button>
        </span>
      )}

      {/* Test helper: the Super Admin's decision, only while the properties module is mocked */}
      {state === "PENDING_APPROVAL" && adminApi.simulateReview && import.meta.env.DEV && (
        <>
          <Button variant="ghost" icon={FlaskConical} className={size} onClick={() => run("Test: Landify approved it.", adminApi.simulateReview, p.id, "approve")}>Test: approve</Button>
          <Button variant="ghost" icon={FlaskConical} className={size} onClick={() => run("Test: Landify requested changes.", adminApi.simulateReview, p.id, "reject")}>Test: request changes</Button>
        </>
      )}

      <ReasonDialog
        open={archiving}
        onClose={() => setArchiving(false)}
        title={`Archive ${p.name}?`}
        description="It disappears from landify.com and no one can start a new purchase. Existing clients keep their plans."
        confirmLabel="Archive listing"
        busy={act.busy}
        error={act.error}
        onConfirm={(reason) => run(`"${p.name}" archived.`, adminApi.archiveProperty, p.id, { reason })}
      />
    </div>
  );
}
