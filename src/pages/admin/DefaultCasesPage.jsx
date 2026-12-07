import { useState } from "react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { Button, ErrorState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { ReasonDialog } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { DEFAULT_OPTIONS, DEFAULT_STAGES, stateOf } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/**
 * /admin/defaults: clients who missed payments (Architecture p.14).
 * The CLIENT chooses downsize / refund / top-up; the admin steps in only when
 * there's no response, and closes cases once the chosen option is carried out.
 */
export default function DefaultCasesPage() {
  const toast = useToast();
  const refreshBadges = useRefreshBadges();
  const { data, loading, error, reload } = useRequest(adminApi.getDefaultCases, {});
  const resolve = useAction(adminApi.resolveDefault);
  const [closing, setClosing] = useState(null);

  return (
    <div className="space-y-6">
      <PageHeader title="Default cases" subtitle="When the grace period ends, the client gets a final notice, then chooses one option. You only step in if they don't respond." />
      <Notice title="How the path works">
        Due date passes → reminders → overdue → grace period ends (set in Company settings) → final notice → the client chooses downsize, refund (minus your deduction) or top-up.
        A receipt waiting for verification pauses these steps for that instalment.
      </Notice>
      <Panel flush>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable
            rows={data}
            loading={loading}
            minWidth={900}
            empty="No default cases. Every client is on track."
            columns={[
              { key: "client", header: "Client", render: (d) => <Stacked main={d.clientName} sub={d.plan.propertyName} /> },
              { key: "paid", header: "Paid so far", render: (d) => <Stacked main={naira(d.plan.amountPaid)} sub={`of ${naira(d.plan.totalPrice)}`} /> },
              { key: "stage", header: "Stage", render: (d) => <StateBadge states={DEFAULT_STAGES} value={d.stage} /> },
              { key: "window", header: "Final notice", render: (d) => (d.finalNoticeAt ? <Stacked strong={false} main={`Sent ${fullDate(d.finalNoticeAt)}`} sub={d.windowEndsAt ? `Window ends ${fullDate(d.windowEndsAt)}` : undefined} /> : "–") },
              { key: "option", header: "Client's choice", render: (d) => (d.option ? <StateBadge states={DEFAULT_OPTIONS} value={d.option} /> : <span className="text-body">Not chosen yet</span>) },
              {
                key: "act", header: <span className="sr-only">Actions</span>,
                render: (d) => d.stage !== "RESOLVED" && (
                  <Button className="h-9! px-3! text-xs!" onClick={() => setClosing(d)}>{d.option ? "Mark carried out" : "Step in"}</Button>
                ),
              },
            ]}
          />
        )}
      </Panel>
      <ReasonDialog
        open={Boolean(closing)}
        onClose={() => setClosing(null)}
        variant="primary"
        title={closing?.option ? `Close: ${stateOf(DEFAULT_OPTIONS, closing.option).label} carried out` : "Step in on this case"}
        description={closing?.option ? "Record what was done (e.g. refund sent, plot reallocated). It's added to the audit log." : "Record what you agreed with the client. Co-owned plots follow rules still being decided (open item 5)."}
        confirmLabel="Close case"
        busy={resolve.busy}
        error={resolve.error}
        onConfirm={async (notes) => {
          if (await resolve.run(closing.id, { action: closing.option ?? "MANUAL", notes })) {
            toast("Case closed.");
            reload();
            refreshBadges();
            return true;
          }
          return false;
        }}
      />
    </div>
  );
}
