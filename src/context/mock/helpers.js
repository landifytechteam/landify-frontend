// Small helpers shared by the mock APIs, plus the business rules both the
// admin and client mocks must agree on (instalment status, applying payments).
import * as db from "./companyDb";

export const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
export const copy = (value) => structuredClone(value);
export const now = () => new Date().toISOString();

/** Throw an error shaped like an axios error, so getErrorMessage() reads it. */
export function fail(message, status = 400) {
  const error = new Error(message);
  error.response = { status, data: { message } };
  throw error;
}

export const byId = (list, id, label = "Record") => list.find((x) => x.id === id) ?? fail(`${label} not found.`, 404);

export const matches = (search, ...fields) =>
  !search || fields.some((f) => String(f ?? "").toLowerCase().includes(search.trim().toLowerCase()));

export function paginate(list, { page = 1, pageSize = 10 } = {}) {
  const start = (page - 1) * pageSize;
  return { items: list.slice(start, start + pageSize), total: list.length, page, pageSize };
}

// ---- Joined views (what the API should return: names, not only ids) --------

export const clientName = (id) => db.clients.find((c) => c.id === id)?.fullName ?? "Unknown client";
export const partnerName = (id) => (id ? db.partners.find((p) => p.id === id)?.fullName ?? "Unknown partner" : null);
export const projectName = (id) => db.projects.find((p) => p.id === id)?.name ?? "No project";

export function propertyView(p) {
  return { ...p, location: `${p.city}, ${p.state}`, projectName: projectName(p.projectId), images: [p.image] };
}

export function planView(plan) {
  const property = db.properties.find((p) => p.id === plan.propertyId);
  const items = db.instalments.filter((i) => i.planId === plan.id);
  const paid = items.reduce((t, i) => t + i.amountPaid, 0);
  const next = items.find((i) => i.status !== "PAID");
  return {
    ...plan,
    propertyName: property?.name,
    propertyLocation: property ? `${property.city}, ${property.state}` : "",
    propertyImage: property?.image,
    plotSize: property?.size,
    clientName: clientName(plan.clientId),
    partnerName: partnerName(plan.leadPartnerId),
    amountPaid: paid,
    balance: plan.totalPrice - paid,
    progressPct: Math.round((paid / plan.totalPrice) * 100),
    nextInstalment: next ? { ...next } : null,
    overdueCount: items.filter((i) => i.status === "OVERDUE").length,
  };
}

export function submissionView(s) {
  const inst = db.instalments.find((i) => i.id === s.instalmentId);
  const plan = db.plans.find((p) => p.id === s.planId);
  const property = plan && db.properties.find((p) => p.id === plan.propertyId);
  const reviewDays = db.settings.receiptReviewDays;
  const open = ["SUBMITTED", "UNDER_REVIEW"].includes(s.status);
  return {
    ...s,
    clientName: clientName(s.clientId),
    propertyName: property?.name ?? "",
    instalmentLabel: inst?.label ?? "",
    reference: inst?.reference ?? "",
    amountDue: inst ? inst.amountDue - inst.amountPaid : 0,
    dueDate: inst?.dueDate,
    // Overdue flag: waiting longer than the company's review window (p.12)
    overdue: open && Date.now() - new Date(s.submittedAt).getTime() > reviewDays * 86400000,
  };
}

// ---- Shared money rules (Architecture p.13) ---------------------------------

/** Recompute one instalment's status from what's paid, due dates and pending receipts. */
export function refreshInstalment(inst) {
  const pending = db.paymentSubmissions.some((s) => s.instalmentId === inst.id && ["SUBMITTED", "UNDER_REVIEW"].includes(s.status));
  const daysToDue = (new Date(inst.dueDate).getTime() - Date.now()) / 86400000;
  if (inst.amountPaid >= inst.amountDue) inst.status = "PAID";
  else if (pending) inst.status = "AWAITING_VERIFICATION";
  else if (daysToDue < 0) inst.status = "OVERDUE";
  else if (inst.amountPaid > 0) inst.status = "PART_PAID";
  else inst.status = daysToDue < 7 ? "DUE" : "UPCOMING";
}

/**
 * Apply received money to an instalment. Rule 3: a smaller amount leaves the
 * rest due; any extra is credited to the next instalments of the same plan.
 * Negative `amount` undoes a payment (reversal).
 */
export function applyPayment(instalmentId, amount) {
  const first = byId(db.instalments, instalmentId, "Instalment");
  const planItems = db.instalments.filter((i) => i.planId === first.planId).sort((a, b) => a.number - b.number);
  let left = amount;
  if (amount < 0) {
    first.amountPaid = Math.max(0, first.amountPaid + amount);
  } else {
    for (const inst of planItems.filter((i) => i.number >= first.number)) {
      if (left <= 0) break;
      const room = inst.amountDue - inst.amountPaid;
      const take = Math.min(room, left);
      inst.amountPaid += take;
      left -= take;
    }
  }
  planItems.forEach(refreshInstalment);
  const plan = db.plans.find((p) => p.id === first.planId);
  if (plan && plan.status !== "DEFAULT") {
    plan.status = planItems.every((i) => i.status === "PAID") ? "COMPLETED" : planItems.some((i) => i.status === "OVERDUE") ? "OVERDUE" : "ACTIVE";
  }
}

// Bring statuses up to date when the mock first loads (dates are relative to now)
db.instalments.forEach(refreshInstalment);
