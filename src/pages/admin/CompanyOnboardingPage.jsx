import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Building2 } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction } from "../../context/hooks";
import { onboardCompany } from "../../context/admin/adminApi";
import { Button, FormError, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field } from "../../components/dashboard/controls";
import { useToast } from "../../components/dashboard/useToast";
import { isEmail, isNigerianPhone } from "../../utils/validation";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

const FIELDS = [
  { key: "name", label: "Company name", placeholder: "Prime Properties Ltd", required: true },
  { key: "email", label: "Company email", placeholder: "info@primeproperties.com", type: "email", required: true },
  { key: "phone", label: "Company phone", placeholder: "08012345678", type: "tel", required: true },
  { key: "cacNumber", label: "CAC registration number", placeholder: "RC-1234567", required: true },
  { key: "tin", label: "Tax ID (TIN)", placeholder: "TIN-98765432-0001", hint: "Optional for now" },
  { key: "address", label: "Office address", placeholder: "14 Victoria Island, Lagos", required: true, multiline: true },
];

/**
 * /admin/onboarding: a Company Admin's first step after signing up.
 * The backend links the account to a new company (POST /companies/onboard).
 * Until then every company-scoped request answers 403 "Company context required".
 */
export default function CompanyOnboardingPage() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const onboard = useAction(onboardCompany);
  const [form, setForm, draft] = useDraft("admin:onboarding", () => Object.fromEntries(FIELDS.map((f) => [f.key, ""])));
  const [errors, setErrors] = useState({});

  // Already linked: nothing to do here
  if (user?.companyId) return <Navigate to="/admin" replace />;

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    for (const f of FIELDS) if (f.required && !form[f.key].trim()) next[f.key] = `Enter the ${f.label.toLowerCase()}.`;
    if (form.email && !isEmail(form.email)) next.email = "Enter a valid email address.";
    if (form.phone && !isNigerianPhone(form.phone)) next.phone = "Enter a Nigerian phone number, e.g. 08012345678.";
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
    const result = await onboard.run(body);
    if (!result) return;
    draft.clear();
    // Remember the link straight away, so the banner goes and the dashboard opens
    updateUser({ companyId: result.companyId ?? "linked", companyName: form.name.trim() });
    toast(`${form.name.trim()} is set up. Landify will review it before you can list properties.`);
    navigate("/admin", { replace: true });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Getting started"
        title="Set up your company"
        subtitle="Landify keeps each company's listings, clients and payments separate. Tell us about yours to open your workspace."
      />
      <Notice title="One-time step" icon={Building2}>
        You'll be the administrator of this company. Landify reviews your company's details (CAC number included) and must approve it before you can list any property.
      </Notice>
      <Panel title="Company details">
        <form onSubmit={submit} noValidate className="space-y-5">
          <DraftNotice draft={draft} />
          <FormError>{onboard.error}</FormError>
          <div className="grid gap-5 md:grid-cols-2">
            {FIELDS.map((f) => (
              <Field
                key={f.key}
                label={f.required ? f.label : `${f.label} (optional)`}
                type={f.type ?? "text"}
                placeholder={f.placeholder}
                multiline={f.multiline}
                className={f.multiline ? "md:col-span-2" : ""}
                value={form[f.key]}
                onChange={set(f.key)}
                error={errors[f.key]}
              />
            ))}
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" icon={Building2} loading={onboard.busy}>Create company workspace</Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
