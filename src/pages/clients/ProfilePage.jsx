import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check } from "lucide-react";
import useAuth from "../../context/useAuth";
import { useAction, useRequest } from "../../context/hooks";
import { accountApi } from "../../context/account/accountApi";
import { clientApi } from "../../context/client/clientApi";
import { Breadcrumbs, Button, ErrorState, FormError, LoadingState, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field, Select, Toggle } from "../../components/dashboard/controls";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { KYC_STATES } from "../../data/statuses";
import { fullDate } from "../../utils/format";
import { NIGERIAN_STATES } from "../../data/nigeria";
import { isNigerianPhone, isStrongPassword } from "../../utils/validation";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

const COUNTRIES = ["Nigeria", "Ghana", "United Kingdom", "United States", "Canada", "Other"];
// The backend's switches (GET/PATCH /me/notification-preferences). It has no
// separate "document alerts" switch yet, so documents fall under announcements.
const PREFS = [
  { key: "paymentUpdates", label: "Payment reminders" },
  { key: "leadUpdates", label: "Reservation updates" },
  { key: "systemAnnouncements", label: "Document and account alerts" },
  { key: "smsAlerts", label: "Also send by SMS" },
];

const splitName = (full = "") => {
  const parts = full.trim().split(/\s+/);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
};
const monthYear = (d) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(d));

/**
 * /clients/profile: GET/PATCH /me, GET/PATCH /me/notification-preferences, GET /kyc/status (✅ all live).
 * The backend stores one `fullName` (split into first/last here) and a state of
 * residence, not a street address. Email is read-only (needs re-verification).
 */
export default function ProfilePage() {
  const { user } = useAuth();
  const profile = useRequest(accountApi.getProfile, {});
  const p = profile.data;
  const name = p?.fullName || user?.fullName || "Your account";
  const joined = p?.createdAt ?? user?.createdAt;

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" subtitle="Manage your personal details and account preferences." />
      <section className="flex flex-col gap-3 rounded-xl bg-brand-50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-2xl font-semibold text-ink">{name}</p>
          <p className="mt-1 text-sm text-body">Client account{joined ? ` · Joined ${monthYear(joined)}` : ""}</p>
        </div>
        {(p?.emailVerified ?? user?.isVerified) && <span className="text-xs font-semibold text-brand-600">Email verified</span>}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {profile.error && !p ? <ErrorState message={profile.error} onRetry={profile.reload} /> : !p ? <LoadingState label="Loading your details…" /> : <PersonalInfo profile={p} onSaved={profile.reload} />}
        <div className="space-y-6">
          <Panel title="Account security">
            <p className="text-sm text-body">Password</p>
            <p className="mt-2 text-xl tracking-[0.2em] text-ink" aria-label="Password hidden">••••••••••••</p>
            {p?.passwordChangedAt && <p className="mt-2 text-xs text-body">Last updated {fullDate(p.passwordChangedAt)}</p>}
            <Button to="password" className="mt-5 w-full">Change password</Button>
          </Panel>
          <IdentityPanel />
          <Preferences />
        </div>
      </div>
    </div>
  );
}

function PersonalInfo({ profile: p, onSaved }) {
  const { user, updateUser } = useAuth();
  const save = useAction(accountApi.updateProfile);
  const initial = () => ({
    ...splitName(p.fullName || user?.fullName),
    phone: p.phone ?? user?.phone ?? "",
    country: p.country || "Nigeria",
    state: p.state ?? "",
  });
  const [form, setForm, draft] = useDraft("client:profile", initial);
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState(false);
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: typeof e === "string" ? e : e.target.value }));
    setErrors((x) => ({ ...x, [k]: undefined }));
    setSaved(false);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.firstName.trim()) next.firstName = "Enter your first name.";
    if (!form.lastName.trim()) next.lastName = "Enter your last name.";
    if (form.phone && form.country === "Nigeria" && !isNigerianPhone(form.phone)) next.phone = "Enter a Nigerian phone number, e.g. 08034567890.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`;
    const res = await save.run({ fullName, phone: form.phone.trim(), country: form.country, state: form.state });
    if (res) {
      updateUser({ fullName, phone: form.phone.trim() });
      draft.clear();
      setSaved(true);
      onSaved();
    }
  };

  return (
    <div className="space-y-6">
      <Panel title="Personal information" subtitle="Keep your details current for a smooth property journey.">
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <DraftNotice draft={draft} />
          <FormError>{save.error}</FormError>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="First name" value={form.firstName} onChange={set("firstName")} error={errors.firstName} autoComplete="given-name" />
            <Field label="Last name" value={form.lastName} onChange={set("lastName")} error={errors.lastName} autoComplete="family-name" />
          </div>
          <Field label="Email address" value={p.email ?? user?.email ?? ""} readOnly hint="To change your email, contact support. It needs a new verification code." />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone number" type="tel" value={form.phone} onChange={set("phone")} error={errors.phone} autoComplete="tel" />
            <Select label="Country" value={form.country} onChange={set("country")} options={COUNTRIES} />
          </div>
          {form.country === "Nigeria"
            ? <Select label="State of residence" value={form.state} onChange={set("state")} options={NIGERIAN_STATES} placeholder="Choose your state" />
            : <Field label="State / region" value={form.state} onChange={set("state")} autoComplete="address-level1" />}
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" variant="primary" loading={save.busy} className="w-40">{saved ? "Changes saved" : "Save changes"}</Button>
            <p className="text-xs text-body">Saved profile details are used on your reservations.</p>
          </div>
        </form>
      </Panel>
      {saved && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-brand-50 px-6 py-4 text-sm font-semibold text-brand-600">
          <Check className="h-4 w-4" aria-hidden /> Your profile changes have been saved.
        </p>
      )}
    </div>
  );
}

function IdentityPanel() {
  const { data, error } = useRequest(clientApi.getKycStatus, {});
  return (
    <Panel title="Identity check" subtitle="Needed once, before you reserve a plot.">
      {error && !data ? <p className="text-sm text-red-700">{error}</p> : (
        <div className="flex items-center justify-between gap-3">
          {data ? <StateBadge states={KYC_STATES} value={data.status} /> : <span className="text-sm text-body">Loading…</span>}
          <Link to="/clients/kyc" className="text-sm font-semibold text-brand-600 hover:underline">{data?.status === "VERIFIED" ? "View" : "Open identity check"}</Link>
        </div>
      )}
    </Panel>
  );
}

function Preferences() {
  const toast = useToast();
  const { data, error } = useRequest(accountApi.getNotificationPrefs, {});
  const save = useAction(accountApi.updateNotificationPrefs);
  // Switches change at once; a failed save puts them back
  const [overrides, setOverrides] = useState({});
  const local = data ? { ...data, ...overrides } : null;

  const flip = async (key, value) => {
    setOverrides((x) => ({ ...x, [key]: value }));
    if (!(await save.run({ [key]: value }))) {
      setOverrides((x) => ({ ...x, [key]: !value }));
      toast(save.lastError() ?? "Couldn't save that setting.", "error");
    }
  };

  return (
    <Panel title="Notification preferences">
      {error && !data ? <p className="text-sm text-red-700">{error}</p> : !local ? <LoadingState /> : (
        <>
          <ul className="space-y-6">
            {PREFS.map((x) => (
              <li key={x.key} className="flex items-center justify-between gap-4">
                <span className="text-sm text-ink">{x.label}</span>
                <Toggle checked={local[x.key] !== false} onChange={(v) => flip(x.key, v)} label={x.label} />
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-body">Account updates are also sent to your verified email address.</p>
        </>
      )}
    </Panel>
  );
}

/** /clients/profile/password: PUT /auth/change-password { currentPassword, newPassword }. */
export function ChangePasswordPage() {
  const change = useAction(accountApi.changePassword);
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.currentPassword) next.currentPassword = "Enter your current password.";
    if (!isStrongPassword(form.newPassword)) next.newPassword = "Use at least 8 characters, including a number and a symbol.";
    else if (form.newPassword === form.currentPassword) next.newPassword = "Choose a password different from your current one.";
    if (form.confirm !== form.newPassword) next.confirm = "The passwords don't match.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (await change.run({ currentPassword: form.currentPassword, newPassword: form.newPassword })) {
      setDone(true);
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl tracking-tight text-ink sm:text-[34px]">Change password</h1>
        <div className="mt-2"><Breadcrumbs items={[{ label: "Profile", to: "/clients/profile" }, { label: "Account security" }]} /></div>
      </div>
      <Button icon={ArrowLeft} to="/clients/profile" className="h-9! text-xs!">Back to profile</Button>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Keep your account secure" subtitle="Choose a strong password you don't use elsewhere.">
          <form onSubmit={onSubmit} noValidate className="space-y-5">
            <FormError>{change.error}</FormError>
            <Field label="Current password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set("currentPassword")} error={errors.currentPassword} />
            <Field label="New password" type="password" autoComplete="new-password" value={form.newPassword} onChange={set("newPassword")} error={errors.newPassword} />
            <Field label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} error={errors.confirm} hint="Use at least 8 characters, including a number and a symbol." />
            {done
              ? <Button variant="primary" to="/clients/profile" className="w-48">Back to profile</Button>
              : <Button type="submit" variant="primary" loading={change.busy} className="w-48">Update password</Button>}
          </form>
        </Panel>
        <section className="self-start rounded-xl bg-brand-50 p-6">
          <h2 className="text-xl font-semibold text-brand-600">A little peace of mind</h2>
          <p className="mt-4 text-sm text-body">Never share your password or payment details with anyone. Landify will not ask for your password by phone or email.</p>
          <p className="mt-6 text-sm text-body">Sign in only through trusted devices and keep your contact details up to date.</p>
        </section>
      </div>
      {done && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-brand-50 px-6 py-4 text-sm font-semibold text-brand-600">
          <Check className="h-4 w-4" aria-hidden /> Your password has been updated.
        </p>
      )}
    </div>
  );
}
