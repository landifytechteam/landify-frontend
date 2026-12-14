import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, CalendarClock, FileCheck2, Hourglass, Landmark, ScanFace, Wallet } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, LoadingState, Notice, PageHeader, Panel, StatCard, StatGrid } from "../../components/dashboard/ui";
import { PlanCard } from "../../components/client/PlanPieces";
import { StateBadge } from "../../components/ui/StateBadge";
import { Reveal } from "../../components/ui/Reveal";
import { KYC_STATES, SUBMISSION_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";

/** /clients: dashboard (GET /client/portfolio). Not in the Nov 2026 designs, so it keeps the earlier layout with the new links. */
export default function ClientsLandingPage() {
  const { user } = useAuth();
  const { data, error, reload } = useRequest(clientApi.getPortfolio, {});

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading your plots…" />;

  const next = data.nextPayment;
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="My land" title={`Hello${user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`} subtitle="Your plots, payments and documents in one place." actions={<Button variant="primary" to="browse">Browse properties</Button>} />

      {/* The anxious moments first (p.10: design the waiting and warning states carefully) */}
      {(data.defaultCases ?? []).map((d) => (
        <Notice key={d.id} tone="gold" icon={AlertTriangle} title="Final notice: action needed">
          A payment on one of your plans is past the grace period. You have until {fullDate(d.windowEndsAt)} to pay, or choose what happens next.{" "}
          <Link to={`default/${d.id}`} className="font-semibold text-brand-600 hover:underline">See your options</Link>
        </Notice>
      ))}
      {data.overdue > 0 && !(data.defaultCases ?? []).length && (
        <Notice tone="gold" icon={AlertTriangle} title={`${data.overdue} overdue payment${data.overdue === 1 ? "" : "s"}`}>
          Pay as soon as you can to keep your plan active. <Link to="payments" className="font-semibold text-brand-600 hover:underline">Go to payments</Link>
        </Notice>
      )}
      {(data.reservations ?? []).filter((r) => r.status === "AWAITING_PAYMENT").map((r) => (
        <Notice key={r.id} icon={CheckCircle2} title={`${r.property?.name ?? "Your plot"} is held for you`}>
          {r.latestSubmission?.status === "PROCESSING" ? "Your receipt is being verified. " : r.depositDueBy ? `Pay and upload your receipt by ${fullDate(r.depositDueBy)} to keep it. ` : "Pay within 7 days to keep it. "}
          <Link to={`reservations/${r.id}`} className="font-semibold text-brand-600 hover:underline">{r.latestSubmission?.status === "PROCESSING" ? "View" : "Pay now"}</Link>
        </Notice>
      ))}
      {data.kycStatus !== "VERIFIED" && (
        <Notice icon={ScanFace} title="Identity check">
          <span className="inline-flex items-center gap-2">Status: <StateBadge states={KYC_STATES} value={data.kycStatus} /></span>{" "}
          You need a verified identity before reserving a plot. <Link to="kyc" className="font-semibold text-brand-600 hover:underline">Open identity check</Link>
        </Notice>
      )}

      <StatGrid>
        <StatCard label="Paid so far" value={naira(data.totals?.paid ?? 0)} detail={`Across ${(data.plans ?? []).length} plot${(data.plans ?? []).length === 1 ? "" : "s"}`} icon={Wallet} tone="dark" />
        <StatCard label="Left to pay" value={naira(data.totals?.balance ?? 0)} detail="Total balance" icon={Landmark} />
        <StatCard label="Next payment" value={next ? naira(next.amountDue - next.amountPaid) : "–"} detail={next ? `${next.propertyName} · ${next.status === "OVERDUE" ? "overdue" : `due ${fullDate(next.dueDate)}`}` : "Nothing due"} icon={CalendarClock} />
        <StatCard label="Documents ready" value={data.documentsReady} detail="Contracts, invoices, letters" icon={FileCheck2} />
      </StatGrid>

      {next && (
        <Reveal className="flex flex-col gap-4 rounded-xl bg-brand-900 p-6 text-white sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-white/75">{next.status === "OVERDUE" ? "Overdue payment" : "Your next payment"}</p>
            <p className="mt-1 text-2xl font-semibold">{naira(next.amountDue - next.amountPaid)} · {next.propertyName}</p>
            <p className="mt-1 text-sm text-white/75">{next.label} · reference <span className="font-mono">{next.reference}</span></p>
          </div>
          <Link to={`pay/${next.id}`} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-gold-500 px-6 text-sm font-semibold text-ink transition-colors hover:bg-gold-400">
            Pay now <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Reveal>
      )}

      {(data.openSubmissions ?? []).length > 0 && (
        <Panel title="Receipts you've sent" subtitle="The company checks each one against their bank statement.">
          <ul className="divide-y divide-line">
            {data.openSubmissions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <Hourglass className="h-5 w-5 text-body" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{naira(s.amountClaimed)} · {s.propertyName} · {s.instalmentLabel}</p>
                  {s.status === "NEEDS_INFO" ? <p className="text-sm text-[#8a6a10]">Question from the company: {s.question}</p> : <p className="text-xs text-body">Sent {fullDate(s.submittedAt)}{s.overdue ? " · Awaiting verification" : ""}</p>}
                </div>
                <StateBadge states={SUBMISSION_STATES} value={s.status} />
                {s.status === "NEEDS_INFO" && <Link to={`pay/${s.instalmentId}`} className="text-sm font-semibold text-brand-600 hover:underline">Reply</Link>}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-ink">My Flex Plans</h2>
        {(data.plans ?? []).length === 0 ? (
          <Panel><p className="py-6 text-center text-sm text-body">You don't have any plans yet. <Link to="browse" className="font-semibold text-brand-600 hover:underline">Browse properties</Link></p></Panel>
        ) : (
          <div className="reveal-stagger grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {(data.plans ?? []).map((p) => (
              <Reveal key={p.id}><PlanCard plan={p} to={`plans/${p.id}`} /></Reveal>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
