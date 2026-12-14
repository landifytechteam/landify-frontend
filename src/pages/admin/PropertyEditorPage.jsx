import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Circle, FileUp, Gift, Landmark, Lock, Trash2 } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { Button, ErrorState, FormError, LoadingState, Notice, Panel, StatusBadge } from "../../components/dashboard/ui";
import { Field, Select } from "../../components/dashboard/controls";
import { useToast } from "../../components/dashboard/useToast";
import { BackLink } from "../../components/salespartner/shared";
import { StateBadge } from "../../components/ui/StateBadge";
import { useCompanyApproval } from "../../context/admin/companyApproval";
import { ListingBlocked } from "../../components/admin/ApprovalGate";
import { ListingActions } from "../../components/admin/ListingActions";
import { LISTING_STATES } from "../../data/statuses";
import { NIGERIAN_BANKS, NIGERIAN_STATES } from "../../data/nigeria";
import { PROPERTY_TYPES } from "../../data/landing";
import { fullDateTime, naira } from "../../utils/format";
import { INSTALMENT_TERMS } from "../../data/paymentOptions";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";
import { ImageUploader } from "../../components/admin/ImageUploader";

const DOC_KINDS = [
  { value: "survey", label: "Registered survey (required)" },
  { value: "C of O", label: "C of O / title document" },
  { value: "brochure", label: "Brochure" },
  { value: "other", label: "Other supporting document" },
];

/**
 * /admin/properties/new and /admin/properties/:propertyId
 * Listing content editor + documents + approval timeline (Architecture p.9, p.17).
 */
export default function PropertyEditorPage() {
  const { propertyId } = useParams();
  const isNew = !propertyId;
  const { data, error, reload } = useRequest(adminApi.getProperty, isNew ? null : propertyId);
  const refreshBadges = useRefreshBadges();
  const approval = useCompanyApproval();

  // The hook keeps the previous listing on screen while the next one loads, so
  // only trust data that belongs to the id in the URL (no stale listing on errors).
  const p = data && String(data.id) === String(propertyId) ? data : null;
  // A company Landify hasn't approved can't create listings (the backend must refuse too)
  if (isNew && !approval.canList) {
    if (approval.status === "LOADING") return <LoadingState label="Checking your company's approval…" />;
    return <div className="space-y-4"><BackLink to="..">Back to properties</BackLink><ListingBlocked /></div>;
  }
  if (!isNew && error && !p) return <div className="space-y-4"><BackLink to="..">Back to properties</BackLink><ErrorState message={error} onRetry={reload} /></div>;
  if (!isNew && !p) return <LoadingState label="Loading listing…" />;

  const locked = p?.lifecycleState === "PENDING_APPROVAL";
  const lastReview = [...(p?.history ?? [])].reverse().find((h) => h.by !== "You" && h.notes);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <BackLink to="..">Back to properties</BackLink>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-ink">{isNew ? "New listing" : p.name}</h1>
            {!isNew && <StateBadge states={LISTING_STATES} value={p.lifecycleState} />}
          </div>
          {!isNew && <ListingActions property={p} onChanged={() => { reload(); refreshBadges(); }} />}
        </div>
      </div>

      {p?.lifecycleState === "REJECTED" && lastReview && (
        <Notice tone="gold" title="Landify requested changes">{lastReview.notes}</Notice>
      )}
      {locked && (
        <Notice icon={Lock} title="Being reviewed by Landify">
          Editing is locked while the review runs. Withdraw it if you need to change something.
        </Notice>
      )}
      {p?.lifecycleState === "APPROVED" && (
        <Notice title="Approved by Landify. Not public yet">
          Buyers can't see this listing until you publish it. Use Publish above when you're ready.
        </Notice>
      )}
      {p?.lifecycleState === "DRAFT" && (
        <Notice tone="gold" title="Draft: only your company can see this">
          When it's ready, submit it to Landify for approval. Once approved, you decide when to publish it.
        </Notice>
      )}
      {p?.lifecycleState === "PUBLISHED" && (
        <Notice tone="gold" title="This listing is live">
          Buyers see changes straight away. Whether edits to a live listing need re-approval is still being decided (open item C).
        </Notice>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ListingForm key={p?.id ?? "new"} property={p} locked={locked} onSaved={reload} />
        {isNew ? (
          <div className="space-y-6">
            <SpecialOffersPanel />
          </div>
        ) : (
          <div className="space-y-6">
            <Checklist property={p} />
            <BankAccountsPanel property={p} onChanged={reload} />
            <DocumentsPanel property={p} locked={locked} onChanged={reload} />
            <SpecialOffersPanel property={p} />
            <TimelinePanel history={p.history} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * How buyers can pay for this property (agreed 8 Dec 2026): outright at the standard
 * price, and/or instalment plans of 3, 6, 9 or 12 months, EACH with its own price per
 * plot and initial deposit per plot. After the deposit, buyers pay any amounts they
 * like, as long as the balance is cleared within the plan's months.
 */
const emptyPlans = () => Object.fromEntries(INSTALMENT_TERMS.map((m) => [m, { on: false, price: "", deposit: "" }]));
const plansFrom = (options) => {
  const out = emptyPlans();
  (options?.plans ?? []).forEach((p) => { out[p.months] = { on: true, price: p.price ?? "", deposit: p.initialDeposit ?? "" }; });
  return out;
};
const planRow = (form, m) => form.plans?.[m] ?? { on: false, price: "", deposit: "" };

function PaymentOptionsFields({ form, setForm, errors, setErrors }) {
  const setPlan = (m, changes) => {
    setForm((f) => ({ ...f, plans: { ...(f.plans ?? emptyPlans()), [m]: { ...planRow(f, m), ...changes } } }));
    setErrors((x) => ({ ...x, paymentOptions: undefined, [`plan${m}`]: undefined }));
  };
  return (
    <fieldset className="space-y-4 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-semibold text-ink">How buyers can pay</legend>
      <label className="flex items-start gap-3 text-sm text-ink">
        <input type="checkbox" checked={form.allowOutright} onChange={(e) => { setForm((f) => ({ ...f, allowOutright: e.target.checked })); setErrors((x) => ({ ...x, paymentOptions: undefined })); }} className="mt-0.5 h-4 w-4 accent-brand-600" />
        <span>Outright payment<span className="block text-xs text-body">The standard price per plot, paid in full within 7 days.</span></span>
      </label>
      <div>
        <p className="text-sm text-ink">Instalment plans</p>
        <p className="text-xs text-body">Tick the plans you offer and set each one's price and deposit per plot. The deposit is due within 7 days; buyers then pay the balance in any amounts before the plan ends.</p>
        <div className="mt-3 space-y-3">
          {INSTALMENT_TERMS.map((m) => {
            const row = planRow(form, m);
            return (
              <div key={m} className={`rounded-lg border p-3 ${row.on ? "border-brand-600 bg-brand-50/40" : "border-line"}`}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-ink">
                  <input type="checkbox" checked={row.on} onChange={(e) => setPlan(m, { on: e.target.checked })} className="h-4 w-4 accent-brand-600" />
                  {m}-month plan
                </label>
                {row.on && (
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <Field label="Plan price per plot (₦)" type="number" min="0" value={row.price} onChange={(e) => setPlan(m, { price: e.target.value })} hint={Number(form.price) > 0 ? `Outright price: ${naira(Number(form.price))}` : undefined} />
                    <Field label="Initial deposit per plot (₦)" type="number" min="0" value={row.deposit} onChange={(e) => setPlan(m, { deposit: e.target.value })} />
                  </div>
                )}
                {errors[`plan${m}`] && <p className="mt-1.5 text-xs text-red-600">{errors[`plan${m}`]}</p>}
              </div>
            );
          })}
        </div>
      </div>
      {errors.paymentOptions && <p className="text-xs text-red-600">{errors.paymentOptions}</p>}
    </fieldset>
  );
}

const list = (text) => text.split(",").map((t) => t.trim()).filter(Boolean);

// The plot count is optional until the backend stores `totalPlots`: requiring a
// value the server drops would block every save.
function ListingForm({ property, locked, onSaved }) {
  const navigate = useNavigate();
  const toast = useToast();
  const isNew = !property;
  const save = useAction(isNew ? adminApi.createProperty : (body) => adminApi.updateProperty(property.id, body));
  const [errors, setErrors] = useState({});
  const [form, setForm, draft] = useDraft(`admin:property:${property?.id ?? "new"}`, () => ({
    name: property?.name ?? "", propertyType: property?.propertyType ?? "Land",
    city: property?.city ?? "", state: property?.state ?? "", address: property?.address ?? "", size: property?.size ?? "", price: property?.price ?? "",
    plotsTotal: property?.plotsTotal ?? "", gpsLat: property?.gpsLat ?? "", gpsLng: property?.gpsLng ?? "",
    description: property?.description ?? "", features: (property?.features ?? []).join(", "),
    insights: property?.insights ?? "", tags: (property?.tags ?? []).join(", "),
    photos: property?.photos ?? [],
    allowOutright: property?.paymentOptions?.allowOutright ?? true,
    plans: plansFrom(property?.paymentOptions),
  }));
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: typeof e === "string" ? e : e.target.value }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = "Name the estate.";
    if (!form.city.trim()) next.city = "Enter the town or area.";
    // The backend requires both (it answers 500 instead of 400 when either is missing, 1 Dec 2026)
    if (!form.address.trim()) next.address = "Enter the street address or nearest landmark.";
    if (!form.description.trim()) next.description = "Write a short summary for buyers.";
    if (!form.state) next.state = "Choose the state.";
    if (!(Number(form.price) > 0)) next.price = "Enter the price per plot.";
    if (form.plotsTotal !== "" && !(Number(form.plotsTotal) > 0)) next.plotsTotal = "How many plots are for sale?";
    const offered = INSTALMENT_TERMS.filter((m) => planRow(form, m).on);
    if (!form.allowOutright && !offered.length) next.paymentOptions = "Allow outright payment, an instalment plan, or both.";
    offered.forEach((m) => {
      const row = planRow(form, m);
      if (!(Number(row.price) > 0)) next[`plan${m}`] = "Enter this plan's price per plot.";
      else if (!(Number(row.deposit) > 0)) next[`plan${m}`] = "Enter the initial deposit per plot.";
      else if (Number(row.deposit) >= Number(row.price)) next[`plan${m}`] = "The deposit must be less than the plan price.";
    });
    if (form.gpsLat !== "" && Math.abs(Number(form.gpsLat)) > 90) next.gpsLat = "Latitude is between -90 and 90.";
    if (form.gpsLng !== "" && Math.abs(Number(form.gpsLng)) > 180) next.gpsLng = "Longitude is between -180 and 180.";
    setErrors(next);
    if (Object.keys(next).length) return;

    const num = (v) => (v === "" ? null : Number(v));
    // A property is the estate itself: it doesn't belong to a project. Projects
    // (special offers) hang off the property instead, so no projectId is sent.
    const body = {
      ...form, name: form.name.trim(), city: form.city.trim(), address: form.address.trim(),
      size: num(form.size), price: Number(form.price), plotsTotal: num(form.plotsTotal),
      gpsLat: num(form.gpsLat), gpsLng: num(form.gpsLng), features: list(form.features), tags: list(form.tags),
      paymentOptions: {
        allowOutright: form.allowOutright,
        plans: offered.map((m) => ({ months: m, price: Number(planRow(form, m).price), initialDeposit: Number(planRow(form, m).deposit) })),
      },
    };
    delete body.allowOutright; delete body.plans;
    const saved = await save.run(body);
    if (!saved) return;
    draft.clear();
    toast(isNew ? "Listing created as a draft." : "Changes saved.");
    if (isNew) navigate(`../${saved.id}`, { relative: "path", replace: true });
    else onSaved();
  };

  return (
    <Panel title="Estate details" subtitle="The estate as every buyer sees it. Special offers for particular groups are added on top of it. Sales partners can suggest changes but never edit.">
      <form onSubmit={submit} noValidate>
        <fieldset disabled={locked} className="space-y-5 disabled:opacity-70">
          <DraftNotice draft={draft} />
          <FormError>{save.error}</FormError>
          <Field label="Estate name" value={form.name} onChange={set("name")} error={errors.name} placeholder="e.g. Eden Crescent" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Property type" value={form.propertyType} onChange={set("propertyType")} options={PROPERTY_TYPES} />
            <Field label="Town / area" value={form.city} onChange={set("city")} error={errors.city} placeholder="Lekki" />
            <div>
              <Select label="State" value={form.state} onChange={set("state")} options={NIGERIAN_STATES} placeholder="Choose a state" />
              {errors.state && <p className="mt-1.5 text-xs text-red-600">{errors.state}</p>}
            </div>
            <Field label="Street address" value={form.address} onChange={set("address")} error={errors.address} placeholder="12 Admiralty Way, or the nearest landmark" />
            <Field label="Plot size (sqm)" type="number" min="0" value={form.size} onChange={set("size")} />
            <Field label="Standard price per plot (₦)" type="number" min="0" value={form.price} onChange={set("price")} error={errors.price} hint="What everyone pays, unless they buy through a special offer." />
            <Field label="Plots for sale" type="number" min="1" value={form.plotsTotal} onChange={set("plotsTotal")} error={errors.plotsTotal} />
          </div>
          <PaymentOptionsFields form={form} setForm={setForm} errors={errors} setErrors={setErrors} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="GPS latitude" type="number" step="any" value={form.gpsLat} onChange={set("gpsLat")} error={errors.gpsLat} placeholder="6.4474" hint="Landify checks the location against this pin." />
            <Field label="GPS longitude" type="number" step="any" value={form.gpsLng} onChange={set("gpsLng")} error={errors.gpsLng} placeholder="3.4739" />
          </div>
          <ImageUploader
            value={form.photos}
            onChange={(photos) => setForm((f) => ({ ...f, photos }))}
            upload={adminApi.uploadImage}
            disabled={locked}
            hint="Site photos, estate layout, artist's impressions or house designs. JPG, PNG or WebP, up to 5 MB each. The first image is the cover buyers see."
          />
          <Field label="Summary" multiline value={form.description} onChange={set("description")} error={errors.description} placeholder="What makes this land a good buy?" />
          <Field label="Features (comma separated)" value={form.features} onChange={set("features")} placeholder="Gated estate, Good road network" />
          <Field label="Insights" multiline value={form.insights} onChange={set("insights")} placeholder="Market trends, nearby developments…" />
          <Field label="Tags (comma separated)" value={form.tags} onChange={set("tags")} placeholder="Serviced plots, C of O" />
          {/* TODO (backend): photo upload uses the same signed-URL flow as documents */}
          <div className="flex justify-end border-t border-line pt-5">
            <Button type="submit" variant="primary" loading={save.busy}>{isNew ? "Create draft" : "Save changes"}</Button>
          </div>
        </fieldset>
      </form>
    </Panel>
  );
}

/**
 * Projects = special offers inside this estate for a target group (e.g. a ladies'
 * price of ₦750k on an ₦800k estate), with benefits set by the company. Buyers who
 * come through an offer keep its terms. Agreed 30 Nov 2026; the backend adds the
 * routes in its next release, so this panel only explains the idea for now.
 * TODO (backend): list/create offers here once the per-property project routes exist.
 */
function SpecialOffersPanel({ property }) {
  return (
    <Panel title="Special offers" subtitle="Optional. A better deal on this estate for a group you want to reach.">
      <div className="flex gap-3 rounded-lg bg-canvas px-4 py-3 text-sm">
        <Gift className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden />
        <p className="text-body">
          For example, the estate sells at ₦800,000 per plot, but a <span className="font-medium text-ink">Ladies' offer</span> lets eligible buyers pay ₦750,000.
          People who buy through an offer keep its benefits, even if the standard price changes.
        </p>
      </div>
      <p className="mt-4 text-sm text-body">
        {property
          ? "Adding offers to this estate arrives with Landify's next server update."
          : "Create the estate first. Offers are added to an estate after it's saved, once Landify's next server update is out."}
      </p>
      <Button className="mt-4" icon={Gift} disabled title="Coming with the next server update">Add special offer</Button>
    </Panel>
  );
}

/** What Landify checks before approving (p.9 review checklist), so admins can fix things first. */
function Checklist({ property: p }) {
  const items = [
    ["Registered survey uploaded", p.documents.some((d) => d.kind === "survey")],
    ["GPS location added", p.gpsLat != null && p.gpsLng != null],
    ["Summary written", Boolean(p.description?.trim())],
    ["Price and plot count set", p.price > 0 && p.plotsTotal > 0],
    ["Payment options set (outright or instalments)", Boolean(p.paymentOptions)],
    ["Bank account added for buyers' payments", p.bankAccounts.length > 0],
    ["At least one photo or design", p.photos.length > 0],
  ];
  return (
    <Panel title="Ready for review?" subtitle="Landify checks these before approving.">
      <ul className="space-y-2.5">
        {items.map(([label, ok]) => (
          <li key={label} className="flex items-center gap-2.5 text-sm">
            {ok ? <CheckCircle2 className="h-5 w-5 text-brand-600" aria-hidden /> : <Circle className="h-5 w-5 text-body/50" aria-hidden />}
            <span className={ok ? "text-ink" : "text-body"}>{label}</span>
            <span className="sr-only">{ok ? "done" : "not done"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-body">Higher-value listings may need extra documents (open item 7).</p>
    </Panel>
  );
}

/**
 * Where buyers of this property pay (manual payments, agreed 8 Dec 2026). Buyers see
 * these accounts after choosing a plan, transfer the money, then upload the receipt.
 * Not part of Landify's approval, so they can be changed at any stage.
 */
function BankAccountsPanel({ property: p, onChanged }) {
  const toast = useToast();
  const save = useAction((accounts) => adminApi.updateBankAccounts(p.id, accounts));
  const [adding, setAdding] = useState(p.bankAccounts.length === 0);
  const [form, setForm] = useState({ bankName: "", accountNumber: "", accountName: "" });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: typeof e === "string" ? e : e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const add = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.bankName) next.bankName = "Choose the bank.";
    if (!/^\d{10}$/.test(form.accountNumber.trim())) next.accountNumber = "Enter the 10-digit account number.";
    else if (p.bankAccounts.some((a) => a.accountNumber === form.accountNumber.trim())) next.accountNumber = "This account is already listed.";
    if (!form.accountName.trim()) next.accountName = "Enter the name on the account.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const res = await save.run([...p.bankAccounts, { bankName: form.bankName, accountNumber: form.accountNumber.trim(), accountName: form.accountName.trim() }]);
    if (!res) return;
    toast("Account added. Buyers will see it on the payment page.");
    setForm({ bankName: "", accountNumber: "", accountName: "" });
    setAdding(false);
    onChanged();
  };
  const remove = async (acc) => {
    if (await save.run(p.bankAccounts.filter((a) => a.accountNumber !== acc.accountNumber))) {
      toast("Account removed.");
      onChanged();
    }
  };

  return (
    <Panel title="Payment accounts" subtitle="Buyers transfer into these accounts, then upload their receipt for you to verify.">
      <div className="space-y-3">
        {p.bankAccounts.length === 0 && !adding && <p className="text-sm text-body">No account yet. Buyers can't pay until you add one.</p>}
        {p.bankAccounts.map((a) => (
          <div key={a.accountNumber} className="flex items-start justify-between gap-3 rounded-lg border border-line p-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{a.bankName}</p>
              <p className="font-mono text-sm text-ink">{a.accountNumber}</p>
              <p className="text-xs text-body">{a.accountName}</p>
            </div>
            <Button variant="ghost" icon={Trash2} className="h-9! text-xs!" disabled={save.busy} onClick={() => remove(a)} aria-label={`Remove ${a.bankName} ${a.accountNumber}`}>Remove</Button>
          </div>
        ))}
        <FormError>{save.error}</FormError>
        {adding ? (
          <form onSubmit={add} noValidate className="space-y-3 rounded-lg border border-line p-3">
            <div>
              <Select label="Bank" value={form.bankName} onChange={set("bankName")} options={NIGERIAN_BANKS} placeholder="Choose the bank" />
              {errors.bankName && <p className="mt-1.5 text-xs text-red-600">{errors.bankName}</p>}
            </div>
            <Field label="Account number" inputMode="numeric" maxLength={10} value={form.accountNumber} onChange={set("accountNumber")} error={errors.accountNumber} />
            <Field label="Account name" value={form.accountName} onChange={set("accountName")} error={errors.accountName} hint="Use the company's business account, never a personal one." />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" loading={save.busy}>Add account</Button>
              {p.bankAccounts.length > 0 && <Button onClick={() => setAdding(false)}>Cancel</Button>}
            </div>
          </form>
        ) : (
          <Button icon={Landmark} onClick={() => setAdding(true)}>Add another account</Button>
        )}
      </div>
    </Panel>
  );
}

function DocumentsPanel({ property: p, locked, onChanged }) {
  const toast = useToast();
  const [kind, setKind] = useState("survey");
  const upload = useAction(adminApi.addPropertyDocument);
  const remove = useAction(adminApi.removePropertyDocument);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast("Files must be 10 MB or smaller.", "error");
    if (await upload.run(p.id, { kind, file })) {
      toast(`${file.name} uploaded.`);
      onChanged();
    }
  };

  return (
    <Panel title="Documents" subtitle="Stored privately. Buyers only see brochures; survey and title go to the plot's owner after full payment.">
      <ul className="divide-y divide-line">
        {p.documents.length === 0 && <li className="py-3 text-sm text-body">No documents yet.</li>}
        {p.documents.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{d.name}</p>
              <p className="text-xs capitalize text-body">{d.kind}</p>
            </div>
            <StatusBadge tone={d.status === "VERIFIED" ? "green" : "grey"}>{d.status === "VERIFIED" ? "Verified by Landify" : "Uploaded"}</StatusBadge>
            {!locked && (
              <button type="button" onClick={async () => (await remove.run(p.id, d.id)) && onChanged()} className="rounded p-1.5 text-red-700 hover:bg-red-50" aria-label={`Remove ${d.name}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!locked && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <FormError>{upload.error}</FormError>
          <Select label="Document type" value={kind} onChange={setKind} options={DOC_KINDS} />
          <label className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-brand-600 px-4 text-sm font-semibold text-brand-600 hover:bg-brand-50 ${upload.busy ? "pointer-events-none opacity-60" : ""}`}>
            <FileUp className="h-4 w-4" aria-hidden />
            {upload.busy ? "Uploading…" : "Upload file"}
            <input type="file" accept=".pdf,image/*" className="sr-only" onChange={onFile} />
          </label>
          <p className="text-xs text-body">PDF or image, up to 10 MB.</p>
        </div>
      )}
    </Panel>
  );
}

function TimelinePanel({ history = [] }) {
  return (
    <Panel title="Approval history" subtitle="Every decision is kept, with Landify's notes.">
      <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
        {[...history].reverse().map((h, i) => (
          <li key={`${h.at}-${i}`} className="relative pl-6">
            <span className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-white ${h.by === "You" ? "bg-body/50" : "bg-gold-500"}`} aria-hidden />
            <p className="text-sm font-semibold text-ink">{h.action}</p>
            <p className="text-xs text-body">{h.by} · {fullDateTime(h.at)}</p>
            {h.notes && <p className="mt-1.5 rounded-md bg-canvas px-3 py-2 text-sm text-ink">{h.notes}</p>}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
