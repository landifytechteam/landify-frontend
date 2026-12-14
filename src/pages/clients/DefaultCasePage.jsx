import { useState } from "react";
import { useParams } from "react-router-dom";
import { AlertTriangle, ArrowDownToLine, Banknote, PlusCircle } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, FormError, LoadingState, Notice, Panel } from "../../components/dashboard/ui";
import { useToast } from "../../components/dashboard/useToast";
import { BackLink } from "../../components/salespartner/shared";
import { StateBadge } from "../../components/ui/StateBadge";
import { DEFAULT_OPTIONS } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/**
 * /clients/default/:caseId: final notice + the three options (Architecture p.14).
 * The CLIENT chooses; paying the overdue amount in the window brings the plan back.
 */
export default function DefaultCasePage() {
  const { caseId } = useParams();
  const toast = useToast();
  const { data: d, error, reload } = useRequest(clientApi.getDefaultCase, caseId);
  const choose = useAction(clientApi.chooseDefaultOption);
  const [picked, setPicked] = useState(null);

  if (error && !d) return <div className="space-y-4"><BackLink to="../..">Back to overview</BackLink><ErrorState message={error} onRetry={reload} /></div>;
  if (!d) return <LoadingState />;

  const overdue = d.plan.nextInstalment;
  const options = [
    { value: "DOWNSIZE", icon: ArrowDownToLine, detail: d.downsizeOptions.length ? `Move to a smaller plot worth up to ${naira(d.plan.amountPaid)} in the same project.` : "No smaller plot in this project is available right now.", disabled: d.downsizeOptions.length === 0 },
    { value: "REFUND", icon: Banknote, detail: `Get ${naira(d.refundAmount)} back: what you've paid minus the company's ${d.deductionPct}% deduction.` },
    { value: "TOP_UP", icon: PlusCircle, detail: "Add money to reach a plot of a meaningful size. The company will contact you with amounts." },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <BackLink to="../..">Back to overview</BackLink>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">{d.option ? "Your choice is recorded" : "Final notice"}</h1>
        <p className="mt-1 text-body">{d.plan.propertyName} · Plan {d.plan.reference}</p>
      </div>

      {d.option ? (
        <Notice title={`You chose: ${DEFAULT_OPTIONS.find((o) => o.value === d.option)?.label}`}>The company will contact you to complete it. You'll get an email and SMS at each step.</Notice>
      ) : (
        <>
          <Notice tone="gold" icon={AlertTriangle} title={`Pay by ${fullDate(d.windowEndsAt)} to keep your plot`}>
            You've paid {naira(d.plan.amountPaid)} of {naira(d.plan.totalPrice)}. Paying the overdue amount before the window closes brings your plan back to active.
          </Notice>
          {overdue && <Button variant="primary" to={`/clients/plans/${overdue.planId}/pay`}>Pay {naira(overdue.amountDue - overdue.amountPaid)} now</Button>}

          <Panel title="Or choose what happens next" subtitle="If you can't continue, pick one option. Nothing happens until you confirm.">
            <div className="space-y-3" role="radiogroup" aria-label="Default options">
              {options.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={picked === o.value}
                  disabled={o.disabled}
                  onClick={() => setPicked(o.value)}
                  className={`flex w-full items-start gap-4 rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${picked === o.value ? "border-brand-600 bg-brand-50/60" : "border-line hover:border-brand-600/40"}`}
                >
                  <o.icon className="mt-0.5 h-6 w-6 shrink-0 text-brand-600" aria-hidden />
                  <span>
                    <span className="flex items-center gap-2 font-semibold text-ink">{DEFAULT_OPTIONS.find((x) => x.value === o.value).label} <StateBadge states={DEFAULT_OPTIONS} value={o.value} /></span>
                    <span className="mt-1 block text-sm text-body">{o.detail}</span>
                  </span>
                </button>
              ))}
            </div>
            <FormError>{choose.error}</FormError>
            <Button
              variant="primary"
              className="mt-4"
              disabled={!picked}
              loading={choose.busy}
              onClick={async () => {
                if (await choose.run(d.id, { option: picked })) {
                  toast("Your choice was sent to the company.");
                  reload();
                }
              }}
            >
              Confirm my choice
            </Button>
            <p className="mt-3 text-xs text-body">If you don't respond, the case stays open until the company contacts you.</p>
          </Panel>
        </>
      )}
    </div>
  );
}
