import { useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ScanFace } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Select } from "../../components/dashboard/controls";
import { SummaryRows } from "../../components/client/PlanPieces";
import { PlotCount } from "../../components/client/ReservationPieces";
import { StateBadge } from "../../components/ui/StateBadge";
import { KYC_STATES } from "../../data/statuses";
import { breakdownRows, choiceLabel, choicesFor, reservationMaths } from "../../data/paymentOptions";
import { naira } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

const STEPS = ["Choose a plan", "Your details", "Pay and upload receipt"];
const RELATIONSHIPS = ["Spouse", "Parent", "Child", "Sibling", "Relative", "Friend", "Other"].map((r) => ({ value: r, label: r }));

/**
 * /clients/reserve/:propertyId?plan=<outright|3|6|9|12>&plots=<n>[&ref=<partnerId>]
 * Agreed 8 Dec 2026 (manual payments, docs/reservation-workflow.html):
 *  - identity (KYC) must be verified first; the server also refuses with 403
 *  - the buyer picks a plot COUNT; the company assigns plot numbers later
 *  - only fixed questions: next of kin and occupation
 *  - no company confirmation: submitting holds the plots for 7 days and opens the
 *    payment page (the property's bank accounts + receipt upload).
 *  - a sales partner is optional; a partner's ?ref= is passed on if present.
 */
export default function ReservePage() {
  const { propertyId } = useParams();
  const [params] = useSearchParams();
  const plan = params.get("plan");
  const ref = params.get("ref");
  const property = useRequest(clientApi.getProperty, propertyId);
  const kyc = useRequest(clientApi.getKycStatus);

  const backTo = `/clients/browse/${propertyId}${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`;
  // No plan picked yet (e.g. arriving from a partner's public link): choose one first
  if (!plan) return <Navigate to={backTo} replace />;

  const back = <Button icon={ArrowLeft} to={backTo} className="h-9! text-xs!">Back to property</Button>;
  if (property.error && !property.data) return <div className="space-y-4">{back}<ErrorState message={property.error} onRetry={property.reload} /></div>;
  if (!property.data || (kyc.loading && !kyc.data)) return <LoadingState label="Preparing your reservation…" />;

  const p = property.data;
  // The link may be stale (option removed by the company): send them back to choose again
  if (!choicesFor(p.paymentOptions).includes(plan)) return <Navigate to={backTo} replace />;

  return <Review property={p} plan={plan} initialPlots={Number(params.get("plots")) || 1} kycStatus={kyc.data?.status ?? (kyc.error ? null : "NOT_STARTED")} kycError={kyc.error} backTo={backTo} partnerRef={ref} />;
}

function Stepper({ step }) {
  return (
    <ol className="flex flex-col gap-3 rounded-xl bg-brand-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      {STEPS.map((label, i) => (
        <li key={label} className="flex items-center gap-4" aria-current={i === step ? "step" : undefined}>
          <span className={`text-sm ${i <= step ? "font-semibold text-brand-600" : "text-body"}`}>
            <span className="mr-2 tabular-nums">{String(i + 1).padStart(2, "0")}</span>{label}
          </span>
          {i < STEPS.length - 1 && <ArrowRight className="hidden h-4 w-4 text-brand-600 sm:block" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

function Review({ property: p, plan, initialPlots, kycStatus, kycError, backTo, partnerRef }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const submit = useAction(clientApi.requestReservation);
  const max = p.plotsAvailable != null ? Number(p.plotsAvailable) : null;
  // Details are kept until the request goes through. The terms box is not:
  // agreeing has to be a fresh choice each time.
  const [form, setForm, draft] = useDraft(`client:reserve:${p.id}`, () => ({
    plots: Math.min(Math.max(1, initialPlots), max || initialPlots),
    kinName: "", kinPhone: "", kinRelationship: "", occupation: "", notes: "",
  }));
  const [errors, setErrors] = useState({});
  const [agreed, setAgreed] = useState(false);

  const m = reservationMaths(p.price, p.paymentOptions, plan, form.plots);
  const verified = kycStatus === "VERIFIED";
  const soldOut = max === 0;
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: typeof e === "string" || typeof e === "number" ? e : e.target.value }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const onSubmit = async () => {
    const next = {};
    if (!form.kinName.trim()) next.kinName = "Add your next of kin's full name.";
    if (!/^\+?[\d\s-]{7,}$/.test(form.kinPhone.trim())) next.kinPhone = "Enter a phone number we can reach them on.";
    if (!form.kinRelationship) next.kinRelationship = "How are they related to you?";
    if (!form.occupation.trim()) next.occupation = "Enter your occupation.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const res = await submit.run(p.id, {
      plotsCount: form.plots,
      paymentOption: m.outright ? "OUTRIGHT" : "INSTALMENT",
      ...(m.outright ? {} : { durationMonths: m.months }),
      nextOfKin: { name: form.kinName.trim(), phone: form.kinPhone.trim(), relationship: form.kinRelationship },
      occupation: form.occupation.trim(),
      ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      ...(partnerRef ? { leadPartnerId: partnerRef } : {}),
    });
    if (!res) return;
    draft.clear();
    // The server should return the reservation; until it does, My properties lists it
    navigate(res.id ? `/clients/reservations/${res.id}` : "/clients/properties", { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Review reservation" subtitle="Check your plots and payment plan, then add a few details for the company." />
      <Stepper step={1} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Your reservation">
            <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center">
              <img src={p.images[0]} alt="" className="h-26 w-full rounded-lg object-cover sm:w-42" />
              <div>
                <h3 className="text-xl font-semibold text-ink">{p.name}</h3>
                <p className="text-sm text-body">{[p.location, p.plotSize && `${p.plotSize} sqm per plot`].filter(Boolean).join(" · ")}</p>
                <span className="mt-2 inline-block rounded-md bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-600">{choiceLabel(plan)}</span>
              </div>
            </div>
            <div className="mt-5"><PlotCount value={form.plots} max={max} onChange={set("plots")} /></div>
            <SummaryRows className="mt-4 border-b border-line pb-3" rows={[
              ...breakdownRows(m),
              { label: "Total payable", value: naira(m.total) },
              { label: "Plot numbers", value: "Assigned by the company after your payment is verified" },
            ]} />
            <p className="mt-3 text-xs text-body">The payment page shows the final amounts.</p>
            <div className="mt-5">
              <h4 className="font-semibold text-ink">Reservation in your name</h4>
              <p className="mt-3 text-ink">{user?.fullName ?? "–"}</p>
              <p className="mt-1 text-xs text-body">{[user?.email, user?.phone].filter(Boolean).join("  ·  ")}</p>
              <Button to="/clients/profile" className="mt-4 h-9! text-xs!">Edit profile</Button>
            </div>
          </Panel>

          <Panel title={`A few details for ${p.companyName || "the company"}`} subtitle="They need these to prepare your documents.">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Next of kin's full name" value={form.kinName} onChange={set("kinName")} error={errors.kinName} autoComplete="off" />
                <Field label="Next of kin's phone" type="tel" value={form.kinPhone} onChange={set("kinPhone")} error={errors.kinPhone} placeholder="0803 000 0000" />
                <div>
                  <Select label="Relationship to you" value={form.kinRelationship} onChange={set("kinRelationship")} options={RELATIONSHIPS} placeholder="Choose one" />
                  {errors.kinRelationship && <p className="mt-1.5 text-xs text-red-600">{errors.kinRelationship}</p>}
                </div>
                <Field label="Your occupation" value={form.occupation} onChange={set("occupation")} error={errors.occupation} placeholder="e.g. Accountant" />
              </div>
              <Field label="Note for the company (optional)" multiline value={form.notes} onChange={set("notes")} placeholder="e.g. I'd prefer plots next to each other." />
            </div>
          </Panel>
        </div>

        <Panel title="Before you reserve" className="self-start">
          <p className="text-sm text-body">{m.outright ? "Pay in full within 7 days" : "Initial deposit, within 7 days"}</p>
          <p className="mt-1 text-3xl font-semibold text-brand-600">{naira(m.deposit)}</p>
          <div className="mt-5 border-t border-line pt-5">
            <h3 className="font-semibold text-ink">What happens next?</h3>
            <ol className="mt-3 space-y-3 text-sm text-body">
              <li>1. You see {p.companyName || "the company"}'s bank account details. Your {form.plots === 1 ? "plot is" : "plots are"} held for 7 days.</li>
              <li>2. Transfer {m.outright ? "the full price" : "the deposit"} and upload your receipt.</li>
              <li>3. {m.outright ? "The company verifies it and you receive your deed of assignment." : `The company verifies it and your plan starts. Pay the balance in any amounts within ${m.months} months; you receive your contract agreement now and the deed of assignment when you finish.`}</li>
            </ol>
            <p className="mt-3 text-xs text-body">You can cancel for free any time before your payment is verified.</p>
          </div>

          {kycError ? (
            <div className="mt-5"><Notice tone="gold" icon={ScanFace} title="We couldn't check your identity status">{kycError}</Notice></div>
          ) : !verified && (
            <div className="mt-5">
              <Notice tone="gold" icon={ScanFace} title={kycStatus === "PENDING" ? "Your identity check is being reviewed" : "Verify your identity first"}>
                <span className="mb-2 flex items-center gap-2">Status: <StateBadge states={KYC_STATES} value={kycStatus ?? "NOT_STARTED"} /></span>
                {kycStatus === "PENDING" ? "You can submit once it's verified. We'll let you know." : "It takes about 3 minutes and is only needed once. It then works with every company on Landify."}
              </Notice>
              {kycStatus !== "PENDING" && <Button variant="primary" to="/clients/kyc" className="mt-3 w-full">Start identity check</Button>}
            </div>
          )}
          {soldOut && <div className="mt-5"><Notice tone="gold" title="Sold out">Every plot is sold or held by another buyer.</Notice></div>}

          <label className="mt-5 flex items-start gap-3 text-sm text-body">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
            I agree to the purchase terms, including paying {m.outright ? "in full" : "the deposit"} within 7 days{m.outright ? "" : ` and the balance within ${m.months} months`}.
          </label>
          <div className="mt-4 space-y-3">
            <DraftNotice draft={draft} />
            <FormError>{submit.error}</FormError>
            <Button variant="primary" className="w-full" loading={submit.busy} disabled={!agreed || !verified || soldOut} onClick={onSubmit}>
              Continue to payment <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
            <Button icon={ArrowLeft} className="w-full" to={backTo}>Change payment plan</Button>
          </div>
          {partnerRef && <p className="mt-3 text-xs text-brand-600">You came through a sales partner's link. The company will see who referred you.</p>}
        </Panel>
      </div>
      <p className="text-sm text-body">A reservation does not transfer ownership. Full payment is required before the deed of assignment is issued.</p>
    </div>
  );
}
