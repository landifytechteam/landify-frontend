import { Link } from "react-router-dom";
import { ArrowRight, Check, Clock3, MapPin } from "lucide-react";
import { StateBadge } from "../ui/StateBadge";
import { HOLDING_STATES } from "../../data/statuses";
import { fullDate, naira } from "../../utils/format";
import { holdingOf, imageOf } from "./planInfo";

/** Progress bar for "how much of my plot is paid". */
export function PaidBar({ pct = 0 }) {
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="h-2 overflow-hidden rounded-full bg-brand-50" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={`${value}% paid`}>
      <div className="h-full rounded-full bg-brand-600 transition-[width] duration-700" style={{ width: `${value}%` }} />
    </div>
  );
}

/** Label on the left, value on the right, with a divider between rows (the designs' summaries). */
export function SummaryRows({ rows, className = "" }) {
  return (
    <dl className={`divide-y divide-line/70 ${className}`}>
      {rows.filter(Boolean).map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-4 py-3 text-sm">
          <dt className="text-body">{r.label}</dt>
          <dd className={`text-right ${r.strong ? "font-semibold text-brand-600" : "font-medium text-ink"}`}>{r.value ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Strip of numbered steps under a status card: "✓ Request submitted · 02 Confirmation · 03 Deposit payment".
 * steps: [{ label, detail, state: "done" | "current" | "todo" }]
 */
export function StepStrip({ steps }) {
  return (
    <ol className="grid gap-4 rounded-xl bg-brand-50 px-6 py-5 sm:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s.label} aria-current={s.state === "current" ? "step" : undefined}>
          <p className={`flex items-center gap-2 text-sm font-semibold ${s.state === "todo" ? "text-body" : s.state === "current" ? "text-[#8a6a10]" : "text-brand-600"}`}>
            {s.state === "done" ? <Check className="h-4 w-4" aria-hidden /> : <span className="tabular-nums">{String(i + 1).padStart(2, "0")}</span>}
            {s.label}
          </p>
          {s.detail && <p className="mt-2 text-sm text-body">{s.detail}</p>}
        </li>
      ))}
    </ol>
  );
}

/** Centred "waiting" card: clock icon, title, short text, a status badge, then children. */
export function WaitingCard({ title, children, badge, footer }) {
  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-line bg-white px-6 py-8 sm:px-8">
      <div className="text-center">
        <span className="mx-auto flex h-18 w-18 items-center justify-center rounded-full bg-[#f6ecc9]">
          <Clock3 className="h-8 w-8 text-[#8a6a10]" strokeWidth={1.6} aria-hidden />
        </span>
        <h2 className="mt-6 text-2xl font-semibold text-ink">{title}</h2>
        <div className="mx-auto mt-3 max-w-xl text-sm text-body">{children}</div>
        {badge && <div className="mt-5 flex justify-center">{badge}</div>}
      </div>
      {footer && <div className="mt-6 border-t border-line pt-2">{footer}</div>}
    </section>
  );
}

/** One plot the client is buying (dashboard). `to` = plan detail. */
export function PlanCard({ plan, to }) {
  const next = plan.nextInstalment;
  return (
    <Link to={to} className="group block overflow-hidden rounded-xl border border-line bg-white transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-20px_rgba(19,38,30,0.45)]">
      <div className="relative aspect-21/9 overflow-hidden">
        <img src={imageOf(plan)} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        <span className="absolute left-3 top-3"><StateBadge states={HOLDING_STATES} value={holdingOf(plan)} /></span>
      </div>
      <div className="space-y-3 p-5">
        <div>
          <h3 className="text-lg font-semibold text-ink">{plan.propertyName}</h3>
          <p className="flex items-center gap-1 text-xs text-body"><MapPin className="h-3.5 w-3.5" aria-hidden />{[plan.propertyLocation, plan.plotSize && `${plan.plotSize} sqm`, plan.reference].filter(Boolean).join(" · ")}</p>
        </div>
        <PaidBar pct={plan.progressPct} />
        <div className="flex justify-between text-sm">
          <span className="text-body">{naira(plan.amountPaid ?? 0)} paid</span>
          <span className="font-semibold text-ink">{naira(plan.balance ?? 0)} left</span>
        </div>
        {next && (
          <div className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${next.status === "OVERDUE" ? "bg-red-50 text-red-700" : "bg-canvas text-ink"}`}>
            <span>{next.label} · {naira(next.amountDue - (next.amountPaid ?? 0))}</span>
            <span>{next.status === "OVERDUE" ? "Overdue" : next.dueDate ? `By ${fullDate(next.dueDate)}` : ""}</span>
          </div>
        )}
        <span className="flex items-center gap-1 text-sm font-medium text-brand-600">
          View plan <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
