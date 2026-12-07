import { useState } from "react";
import { Modal } from "../dashboard/Modal";
import { Button, FormError } from "../dashboard/ui";
import { Field } from "../dashboard/controls";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";

/**
 * Invite a company administrator for one fixed company (used on the company page).
 * `onInvite({ name, email })` should return truthy when it worked.
 */
export function InviteAdminModal({ open, onClose, company, validityDays = 7, ...formProps }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite administrator"
      description={`They'll manage ${company?.name} only. The invitation expires after ${validityDays} days.`}
    >
      <InviteForm key={company?.id} onClose={onClose} company={company} {...formProps} />
    </Modal>
  );
}

function InviteForm({ onClose, company, onInvite, busy, error }) {
  const [form, setForm, draft] = useDraft(`superadmin:invite-admin:${company?.id}`, { name: "", email: "" });
  const { name, email } = form;
  const setName = (v) => setForm((f) => ({ ...f, name: v }));
  const setEmail = (v) => setForm((f) => ({ ...f, email: v }));
  const [touched, setTouched] = useState(false);

  const emailError = !/^\S+@\S+\.\S+$/.test(email)
    ? "Enter a valid email address."
    : undefined;

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (emailError) return;
    if (await onInvite({ name, email: email.trim() })) {
      draft.clear();
      onClose();
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <DraftNotice draft={draft} />
      <Field
        label="Full name (optional)"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Kemi Adeyemi"
      />
      <Field
        label="Work email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="name@company.com"
        error={touched ? emailError : undefined}
      />
      <FormError>{error}</FormError>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" loading={busy}>
          Send invitation
        </Button>
      </div>
    </form>
  );
}
