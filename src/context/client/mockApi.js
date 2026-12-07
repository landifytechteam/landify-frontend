// ---------------------------------------------------------------------------
// FAKE backend for the Client screens. Uses the same company data as the admin
// mock (mock/companyDb.js), so what a client submits appears on the admin side.
// The logged-in client is CURRENT_CLIENT_ID (Chinedu Okafor) in mock mode.
// ---------------------------------------------------------------------------
import * as db from "../mock/companyDb";
import { byId, copy, fail, now, planView, propertyView, refreshInstalment, submissionView, wait, applyPayment } from "../mock/helpers";

const me = () => byId(db.clients, db.CURRENT_CLIENT_ID, "Client");
const myPlans = () => db.plans.filter((p) => p.clientId === db.CURRENT_CLIENT_ID);
const ownPlan = (planId) => {
  const plan = byId(db.plans, planId, "Plan");
  if (plan.clientId !== db.CURRENT_CLIENT_ID) fail("Plan not found.", 404); // tenancy: never someone else's
  return plan;
};
const ownInstalment = (id) => {
  const inst = byId(db.instalments, id, "Instalment");
  ownPlan(inst.planId);
  return inst;
};

export const portfolio = {
  async getPortfolio() {
    await wait();
    const plans = myPlans().map(planView);
    const instalments = db.instalments.filter((i) => plans.some((p) => p.id === i.planId));
    const upcoming = instalments.filter((i) => i.status !== "PAID").sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
    return copy({
      kycStatus: me().kycStatus,
      plans,
      totals: { paid: plans.reduce((t, p) => t + p.amountPaid, 0), balance: plans.reduce((t, p) => t + p.balance, 0) },
      nextPayment: upcoming[0] ? { ...upcoming[0], planId: upcoming[0].planId, propertyName: plans.find((p) => p.id === upcoming[0].planId)?.propertyName } : null,
      overdue: upcoming.filter((i) => i.status === "OVERDUE").length,
      openSubmissions: db.paymentSubmissions.filter((s) => s.clientId === db.CURRENT_CLIENT_ID && ["SUBMITTED", "UNDER_REVIEW", "NEEDS_INFO"].includes(s.status)).map(submissionView),
      defaultCases: db.defaultCases.filter((d) => d.clientId === db.CURRENT_CLIENT_ID && d.stage !== "RESOLVED"),
      documentsReady: db.documents.filter((d) => d.clientId === db.CURRENT_CLIENT_ID && d.status === "READY").length,
    });
  },
  /** Approved + published listings the client can reserve (the marketplace, p.9). */
  async getAvailableProperties() {
    await wait();
    return copy(db.properties.filter((p) => p.lifecycleState === "PUBLISHED" && p.plotsAvailable > 0).map(propertyView));
  },
};

export const plans = {
  async getPlan(id) {
    await wait();
    const plan = ownPlan(id);
    return copy({
      ...planView(plan),
      instalments: db.instalments.filter((i) => i.planId === id).sort((a, b) => a.number - b.number),
      submissions: db.paymentSubmissions.filter((s) => s.planId === id).map(submissionView).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)),
      documents: db.documents.filter((d) => d.planId === id),
    });
  },
  async getPayments() {
    await wait();
    const planIds = myPlans().map((p) => p.id);
    const names = Object.fromEntries(myPlans().map((p) => [p.id, planView(p).propertyName]));
    return copy({
      schedule: db.instalments.filter((i) => planIds.includes(i.planId)).map((i) => ({ ...i, propertyName: names[i.planId] })).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)),
      submissions: db.paymentSubmissions.filter((s) => s.clientId === db.CURRENT_CLIENT_ID).map(submissionView).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)),
    });
  },
  /** p.11: "the app asks the API for the plan's payment instructions". No screen hard-codes a mode. */
  async getPaymentInstructions(instalmentId) {
    await wait();
    const inst = ownInstalment(instalmentId);
    const plan = planView(byId(db.plans, inst.planId));
    const pending = db.paymentSubmissions.find((s) => s.instalmentId === inst.id && ["SUBMITTED", "UNDER_REVIEW"].includes(s.status));
    const needsInfo = db.paymentSubmissions.find((s) => s.instalmentId === inst.id && s.status === "NEEDS_INFO");
    return copy({
      mode: db.settings.paymentMode,
      instalment: inst,
      plan: { id: plan.id, propertyName: plan.propertyName, reference: plan.reference },
      amountDue: inst.amountDue - inst.amountPaid,
      reference: inst.reference,
      reviewDays: db.settings.receiptReviewDays,
      bankAccounts: db.settings.paymentMode === "MANUAL" ? db.collectionAccounts.filter((a) => a.isActive) : [],
      pendingSubmission: pending ? submissionView(pending) : null,
      openQuestion: needsInfo ? submissionView(needsInfo) : null,
    });
  },
  /** Manual mode: the client's upload never changes a balance; the admin verifies it (p.18). */
  async submitPayment(instalmentId, body) {
    await wait(700);
    const inst = ownInstalment(instalmentId);
    if (inst.status === "PAID") fail("This instalment is already paid.");
    if (!body.receiptName) fail("Attach the receipt (image or PDF).");
    const duplicate = db.paymentSubmissions.some((s) => s.transferRef === body.transferRef.trim());
    // Answering a question closes the old submission: the client uploads again (p.12)
    db.paymentSubmissions.filter((s) => s.instalmentId === inst.id && s.status === "NEEDS_INFO").forEach((s) => (s.status = "REJECTED", s.reason = "Replaced by a new upload."));
    // Mock only: a local preview link so the admin's review screen shows the image.
    // The real flow stores the file privately and hands out short-lived links (p.16).
    const { receiptFile, ...fields } = body;
    const receiptUrl = receiptFile?.type?.startsWith("image/") ? URL.createObjectURL(receiptFile) : null;
    const submission = {
      id: `ps${Date.now()}`, instalmentId: inst.id, planId: inst.planId, clientId: db.CURRENT_CLIENT_ID, ...fields, receiptUrl,
      amountClaimed: Number(body.amountClaimed), transferRef: body.transferRef.trim(), status: "SUBMITTED", submittedAt: now(),
      amountReceived: null, receivedAt: null, notes: "", question: "", reason: "", duplicate,
    };
    db.paymentSubmissions.push(submission);
    refreshInstalment(inst);
    return copy(submissionView(submission));
  },
  /** Gateway mode stand-in: the real flow redirects to Paystack/Flutterwave and a webhook confirms. */
  async startGatewayCheckout(instalmentId) {
    await wait(1200);
    const inst = ownInstalment(instalmentId);
    applyPayment(inst.id, inst.amountDue - inst.amountPaid);
    return { status: "success", reference: inst.reference };
  },
};

export const kyc = {
  async getKycStatus() {
    await wait();
    const c = me();
    const latest = [...db.kycSubmissions].reverse().find((k) => k.clientId === c.id);
    return copy({ status: c.kycStatus, flags: c.kycFlags, maxFlags: db.settings.kycMaxFlags, requirements: db.settings.kycRequirements, latest: latest ?? null });
  },
  async submitKyc(body) {
    await wait(900);
    const c = me();
    if (c.kycStatus === "RESTRICTED") fail("Your account is restricted after repeated failed checks. Contact the company.", 403);
    if (c.kycStatus === "VERIFIED") fail("You're already verified.");
    const submission = { id: `ky${Date.now()}`, clientId: c.id, ...body, status: "PENDING", submittedAt: now(), notes: "", autoCheck: "Automatic check passed. Waiting for company review." };
    db.kycSubmissions.push(submission);
    c.kycStatus = "PENDING";
    return copy(submission);
  },
};

export const reservations = {
  /** Everything the Reserve flow needs: property, KYC status, the company's form and plan options. */
  async getReservation(propertyId) {
    await wait();
    const p = byId(db.properties, propertyId, "Property");
    if (p.lifecycleState !== "PUBLISHED") fail("This property isn't open for reservation.", 404);
    return copy({
      property: propertyView(p),
      kycStatus: me().kycStatus,
      form: db.subscriptionForm,
      terms: { depositPct: 25, termOptions: [3, 6, 12], frequency: "monthly", paymentMode: db.settings.paymentMode },
    });
  },
  async reserve(propertyId, { answers, termMonths, signature, leadPartnerId }) {
    await wait(1000);
    const p = byId(db.properties, propertyId, "Property");
    if (me().kycStatus !== "VERIFIED") fail("Complete your identity check (KYC) before reserving.", 403);
    if (!signature?.trim()) fail("Sign the contract to continue.");
    if (p.plotsAvailable < 1) fail("Sorry, this property just sold out.", 409);
    const subscription = { id: `sb${Date.now()}`, clientId: db.CURRENT_CLIENT_ID, propertyId, leadPartnerId: leadPartnerId ?? null, createdAt: now(), answers };
    db.subscriptions.push(subscription);
    const id = `pl${Date.now()}`;
    const deposit = Math.round(p.price * 0.25);
    const ref = `LND-${String(db.plans.length + 41).padStart(4, "0")}`;
    db.plans.push({ id, clientId: db.CURRENT_CLIENT_ID, propertyId, subscriptionId: subscription.id, leadPartnerId: subscription.leadPartnerId, type: "FLEX", totalPrice: p.price, deposit, termMonths: Number(termMonths), frequency: "monthly", status: "RESERVED", startDate: now(), reference: ref });
    const monthly = Math.round((p.price - deposit) / termMonths);
    for (let n = 0; n <= termMonths; n++) {
      db.instalments.push({ id: `${id}-i${n}`, planId: id, number: n, reference: `${ref}-${String(n).padStart(2, "0")}`, label: n === 0 ? "Deposit" : `Instalment ${n}`, dueDate: new Date(Date.now() + (n === 0 ? 3 : n * 30) * 86400000).toISOString(), amountDue: n === 0 ? deposit : monthly, amountPaid: 0, status: n === 0 ? "DUE" : "UPCOMING" });
    }
    p.plotsAvailable -= 1;
    db.documents.push(
      { id: `doc${Date.now()}a`, planId: id, clientId: db.CURRENT_CLIENT_ID, kind: "contract", name: "Contract of Sale", status: "NOT_AVAILABLE" },
      { id: `doc${Date.now()}b`, planId: id, clientId: db.CURRENT_CLIENT_ID, kind: "invoice", name: "Invoice + acknowledgement letter", status: "NOT_AVAILABLE" },
    );
    return copy(planView(db.plans.find((x) => x.id === id)));
  },
};

export const documents = {
  async getDocuments() {
    await wait();
    return copy(db.documents.filter((d) => d.clientId === db.CURRENT_CLIENT_ID).map((d) => ({ ...d, propertyName: planView(byId(db.plans, d.planId)).propertyName, turnaroundDays: db.settings.docTurnaroundDays })));
  },
  /** Real flow: access check, then a short-lived download URL (p.16). */
  async getDownloadUrl(id) {
    await wait(400);
    const d = byId(db.documents, id, "Document");
    if (d.clientId !== db.CURRENT_CLIENT_ID) fail("Document not found.", 404);
    if (d.status !== "READY") fail("This document isn't ready yet.");
    return { url: null, name: d.name, expiresInSeconds: 300 };
  },
};

export const defaults = {
  async getDefaultCase(id) {
    await wait();
    const d = byId(db.defaultCases, id, "Case");
    if (d.clientId !== db.CURRENT_CLIENT_ID) fail("Case not found.", 404);
    const plan = planView(byId(db.plans, d.planId));
    const smaller = db.properties.filter((p) => p.projectId === byId(db.properties, plan.propertyId).projectId && p.price <= plan.amountPaid && p.lifecycleState === "PUBLISHED");
    return copy({ ...d, plan, refundAmount: Math.round(plan.amountPaid * (1 - d.deductionPct / 100)), downsizeOptions: smaller.map(propertyView) });
  },
  async chooseDefaultOption(id, { option }) {
    await wait(600);
    const d = byId(db.defaultCases, id, "Case");
    if (d.clientId !== db.CURRENT_CLIENT_ID) fail("Case not found.", 404);
    d.option = option;
    d.stage = "OPTION_CHOSEN";
    return copy(d);
  },
};

export const feedback = {
  async getMyFeedback() {
    await wait();
    const name = me().fullName;
    return copy(db.feedback.filter((f) => f.authorName === name));
  },
  async submitFeedback(body) {
    await wait(500);
    const entry = { id: `fb${Date.now()}`, authorName: me().fullName, read: false, createdAt: now(), rating: null, ...body };
    db.feedback.push(entry);
    return copy(entry);
  },
};
