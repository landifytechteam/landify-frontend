import { useState } from "react";
import { Link } from "react-router-dom";
import { FileUp, Hourglass, ShieldAlert, ShieldCheck } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, FormError, LoadingState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Select } from "../../components/dashboard/controls";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { KYC_STATES } from "../../data/statuses";
import { fullDate } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

/**
 * /clients/kyc: identity check, needed only when reserving a plot (Architecture p.7, p.10).
 * Each company sets what it needs; repeated failures restrict the account.
 */
export default function ClientKycPage() {
  const { data, error, reload } = useRequest(clientApi.getKycStatus, {});
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Checking your identity status…" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Identity check" subtitle="We only ask for this when you reserve a plot. Your documents are stored privately; only you and the company can see them." />
      <div className="flex items-center gap-2 text-sm text-body">Status: <StateBadge states={KYC_STATES} value={data.status} /></div>

      {data.status === "VERIFIED" && (
        <Notice icon={ShieldCheck} title="You're verified">You can reserve plots straight away. <Link to="../browse" relative="path" className="font-semibold text-brand-600 hover:underline">Browse land</Link></Notice>
      )}
      {data.status === "PENDING" && (
        <Panel>
          <div className="flex gap-4">
            <Hourglass className="h-8 w-8 shrink-0 animate-pulse text-gold-500" aria-hidden />
            <div>
              <p className="font-semibold text-ink">We're checking your documents</p>
              <p className="mt-1 text-sm text-body">The automatic check usually takes a few minutes. If it needs a person to look, the company reviews it, normally within a working day. We'll email and text you when it's done.</p>
              {data.latest && <p className="mt-2 text-xs text-body">Sent {fullDate(data.latest.submittedAt)}</p>}
            </div>
          </div>
        </Panel>
      )}
      {data.status === "RESTRICTED" && (
        <Notice tone="gold" icon={ShieldAlert} title="Your account is restricted">
          After {data.maxFlags} unsuccessful checks we can't accept more attempts online. Contact the company and they'll help you finish.
        </Notice>
      )}
      {(data.status === "NOT_STARTED" || data.status === "FAILED") && (
        <>
          {data.status === "FAILED" && (
            <Notice tone="gold" icon={ShieldAlert} title="The last check didn't pass">
              {data.latest?.notes || "Something didn't match."} Fix it and try again. Attempts left: {Math.max(0, data.maxFlags - data.flags)}.
            </Notice>
          )}
          <KycForm requirements={data.requirements} onDone={reload} />
        </>
      )}
    </div>
  );
}

function FileField({ label, file, onChange, error, accept = "image/*,.pdf", hint }) {
  return (
    <div>
      <span className="mb-1.5 block text-sm text-body">{label}</span>
      <label className={`flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-4 py-3.5 ${error ? "border-red-500" : "border-line hover:border-brand-600"}`}>
        <FileUp className="h-5 w-5 text-brand-600" aria-hidden />
        <span className="text-sm text-ink">{file ? file.name : "Choose a file"}</span>
        <input type="file" accept={accept} className="sr-only" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
      </label>
      {hint && !error && <span className="mt-1.5 block text-xs text-body">{hint}</span>}
      {error && <span className="mt-1.5 block text-xs text-red-600">{error}</span>}
    </div>
  );
}

function KycForm({ requirements: need, onDone }) {
  const toast = useToast();
  const submit = useAction(clientApi.submitKyc);
  // Typed details are kept until sent; the photos have to be chosen again after a reload
  const [form, setForm, draft] = useDraft("client:kyc", { idType: "NIN", idNumber: "", dateOfBirth: "", address: "" });
  const [files, setFiles] = useState({ idDocument: null, selfie: null });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: typeof e === "string" ? e : e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (need.idNumber && !/^\d{11}$/.test(form.idNumber)) next.idNumber = `Your ${form.idType} is 11 digits.`;
    if (need.dateOfBirth && !form.dateOfBirth) next.dateOfBirth = "Enter your date of birth.";
    if (need.address && form.address.trim().length < 10) next.address = "Enter your full address.";
    if (need.idDocument && !files.idDocument) next.idDocument = "Upload your ID.";
    if (need.selfie && !files.selfie) next.selfie = "Take or upload a selfie.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const body = { ...form, idDocument: files.idDocument, idDocumentName: files.idDocument?.name, selfie: files.selfie, selfieName: files.selfie?.name };
    if (await submit.run(body)) {
      draft.clear();
      toast("Sent. We'll let you know as soon as it's checked.");
      onDone();
    }
  };

  return (
    <Panel title="Verify your identity" subtitle="Use the details exactly as they appear on your ID.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <DraftNotice draft={draft} />
        <FormError>{submit.error}</FormError>
        {need.idNumber && (
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <Select label="ID type" value={form.idType} onChange={set("idType")} options={[{ value: "NIN", label: "NIN" }, { value: "BVN", label: "BVN" }]} />
            <Field label={`${form.idType} number`} inputMode="numeric" maxLength={11} value={form.idNumber} onChange={(e) => setForm({ ...form, idNumber: e.target.value.replace(/\D/g, "") })} error={errors.idNumber} />
          </div>
        )}
        {need.dateOfBirth && <Field label="Date of birth" type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} error={errors.dateOfBirth} />}
        {need.address && <Field label="Residential address" multiline value={form.address} onChange={set("address")} error={errors.address} />}
        <div className="grid gap-4 sm:grid-cols-2">
          {need.idDocument && <FileField label="ID document" file={files.idDocument} onChange={(f) => setFiles({ ...files, idDocument: f })} error={errors.idDocument} hint="NIN slip, passport, driver's licence or voter's card." />}
          {need.selfie && <FileField label="Selfie" accept="image/*" file={files.selfie} onChange={(f) => setFiles({ ...files, selfie: f })} error={errors.selfie} hint="Face the camera in good light, no hat or glasses." />}
        </div>
        <Button type="submit" variant="primary" loading={submit.busy}>Submit for checking</Button>
      </form>
    </Panel>
  );
}
