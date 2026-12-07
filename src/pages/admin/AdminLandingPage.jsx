import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CreditCard, Handshake, LandPlot, MessageSquare, ScanFace, Users, Wallet } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { ErrorState, LoadingState, Notice, PageHeader, Panel, StatCard, StatGrid } from "../../components/dashboard/ui";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { Reveal } from "../../components/ui/Reveal";
import { stateOf, PAYMENT_MODES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/** /admin: what needs the Company Admin's attention today. */
export default function AdminLandingPage() {
  const { user } = useAuth();
  const { data, error, reload } = useRequest(adminApi.getOverview, {});

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading your company dashboard…" />;

  const { listings, payments } = data;
  // The to-do list: only rows with something waiting
  const todo = [
    { count: payments.toVerify, label: ["payment receipt", "payment receipts", "to verify"], detail: payments.overdueReviews ? `${payments.overdueReviews} past your review window` : "Oldest first", to: "payments", icon: CreditCard, urgent: payments.overdueReviews > 0 },
    { count: data.kycToReview, label: ["identity check", "identity checks", "to review"], detail: "Clients can't reserve until verified", to: "kyc", icon: ScanFace },
    { count: data.partnersToApprove, label: ["sales partner application", "sales partner applications", ""], detail: "Run your onboarding checks", to: "partners", icon: Handshake },
    { count: listings.rejected, label: ["listing", "listings", "with requested changes"], detail: "Read Landify's notes and resubmit", to: "properties?state=REJECTED", icon: LandPlot, urgent: true },
    { count: listings.approved, label: ["approved listing", "approved listings", "not yet published"], detail: "Publish them to go live", to: "properties?state=APPROVED", icon: LandPlot },
    { count: data.openDefaults, label: ["default case", "default cases", "open"], detail: "Clients who missed payments", to: "defaults", icon: AlertTriangle, urgent: true },
    { count: data.unreadFeedback, label: ["unread feedback message", "unread feedback messages", ""], detail: "Private feedback and suggestions", to: "feedback", icon: MessageSquare },
  ].filter((t) => t.count > 0);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Company dashboard" title={`Welcome back${user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`} subtitle="Here's what needs your attention across listings, clients and payments." />

      <StatGrid>
        <StatCard label="Published listings" value={listings.published} detail={`${listings.pending} waiting for Landify review`} icon={LandPlot} tone="dark" />
        <StatCard label="Active clients" value={data.clients.active} detail={`${data.clients.total} in total`} icon={Users} />
        <StatCard label="Collected this month" value={naira(payments.collectedThisMonth)} detail="Verified payments only" icon={Wallet} />
        <StatCard label="Overdue instalments" value={payments.overdueInstalments} detail="Reminders go out automatically" icon={AlertTriangle} />
      </StatGrid>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel title="Needs your attention" subtitle={todo.length ? "Most urgent first" : undefined}>
          {todo.length === 0 ? (
            <p className="py-6 text-center text-sm text-body">You're all caught up. Nothing is waiting for you.</p>
          ) : (
            <ul className="reveal-stagger divide-y divide-line">
              {[...todo].sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent))).map((t) => (
                <Reveal as="li" key={t.to}>
                  <Link to={t.to} className="group flex items-center gap-4 py-3.5">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${t.urgent ? "bg-red-50 text-red-700" : "bg-brand-50 text-brand-600"}`}>
                      <t.icon className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink">
                        {t.count} {t.count === 1 ? t.label[0] : t.label[1]} {t.label[2]}
                      </span>
                      <span className="block text-xs text-body">{t.detail}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-body transition-transform group-hover:translate-x-1" aria-hidden />
                  </Link>
                </Reveal>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Listings by stage" subtitle="Approved is cleared by Landify; Published is live to buyers.">
          <ol className="space-y-3">
            {[
              ["Draft", listings.draft, "DRAFT"],
              ["Pending approval", listings.pending, "PENDING_APPROVAL"],
              ["Approved", listings.approved, "APPROVED"],
              ["Published", listings.published, "PUBLISHED"],
              ["Changes requested", listings.rejected, "REJECTED"],
            ].map(([label, count, state]) => (
              <li key={state}>
                <Link to={`properties?state=${state}`} className="flex items-center justify-between rounded-lg border border-line px-4 py-3 text-sm hover:border-brand-600/40">
                  <span className="text-ink">{label}</span>
                  <span className="font-semibold text-ink">{count}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      {/* Payment mode lives in company settings, which aren't on the backend yet (null) */}
      {data.paymentMode && (
      <Notice title={`Payment mode: ${stateOf(PAYMENT_MODES, data.paymentMode).label}`}>
        {data.paymentMode === "MANUAL"
          ? "Clients transfer to your bank account and upload a receipt. You confirm each one in Payment verification."
          : "Payments are confirmed automatically by the gateway."}{" "}
        <Link to="settings" className="font-medium text-brand-600 hover:underline">Change in Company settings</Link>
      </Notice>
      )}

      <Panel title="Recent subscriptions" subtitle="Where each sale came from" action={<Link to="subscriptions" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>} flush>
        <DataTable
          minWidth={560}
          rows={data.recentSubscriptions}
          columns={[
            { key: "client", header: "Client", render: (s) => <Stacked main={s.clientName} sub={fullDate(s.createdAt)} /> },
            { key: "property", header: "Property", render: (s) => s.propertyName },
            { key: "source", header: "Lead source", render: (s) => s.leadPartner ? `Partner link · ${s.leadPartner}` : "Direct" },
          ]}
          empty="No subscriptions yet."
        />
      </Panel>
    </div>
  );
}
