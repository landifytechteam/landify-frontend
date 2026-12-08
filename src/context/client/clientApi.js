import api from "../../api/axios";
import { publicApi } from "../public/publicApi";
import { data, first, idOf, listOf, nameOf, notOnServer, num, placeOf, upper } from "../../api/shape";
import { uploadProtectedFile } from "../../api/cloudinary";
import { reservationMaths, toPaymentOptions } from "../../data/paymentOptions";

// ---------------------------------------------------------------------------
// EVERY Client (buyer) request lives here. ALWAYS LIVE: no mock data.
// ✅ live (28 Nov 2026): /public/properties[/:id], /client/portfolio, /client/payments,
//    /plans/:id, /instalments/:id/payment-instructions, /instalments/:id/checkout,
//    POST /payment-submissions, /kyc/status, POST /kyc/submissions, /client/documents,
//    /documents/:id/download-url, /default-cases/:id[/choose], GET/POST /feedback
// ❌ not on the server yet: notifications, payment receipts (PDF), and most of
//    the reservation flow agreed 7 Dec 2026 (docs/reservation-workflow.html):
//    GET /reservations/:id, cancel, and company confirm/decline.
// Most client responses aren't documented field by field, so the mappers below
// accept the usual names. If something shows "–", add the backend's name here.
//
// Rules from the architecture the backend must keep:
//  - A client only ever sees their OWN plans, reservations, payments and documents.
//  - A client upload never changes a balance; only a gateway webhook or an
//    admin verification completes a payment (p.18).
//  - Card details are typed on the gateway's page, never on Landify's.
// ---------------------------------------------------------------------------

// ---- Mappers -------------------------------------------------------------------

const PLAN_STATUS = { PENDING: "RESERVED", RESERVED: "RESERVED", ACTIVE: "ACTIVE", ONGOING: "ACTIVE", OVERDUE: "OVERDUE", DEFAULT: "DEFAULT", DEFAULTED: "DEFAULT", COMPLETED: "COMPLETED", PAID: "COMPLETED", ALLOCATED: "COMPLETED", CANCELLED: "CANCELLED" };
const INSTALMENT_STATUS = { PENDING: "UPCOMING", UPCOMING: "UPCOMING", DUE: "DUE", PART_PAID: "PART_PAID", PARTIALLY_PAID: "PART_PAID", AWAITING_VERIFICATION: "AWAITING_VERIFICATION", PROCESSING: "AWAITING_VERIFICATION", PAID: "PAID", OVERDUE: "OVERDUE" };

const toInstalment = (raw = {}, i = 0) => {
  const number = num(first(raw.number, raw.instalmentNumber, raw.sequence)) ?? i;
  return {
    id: idOf(raw),
    number,
    kind: upper(raw.kind ?? raw.type) || (number === 0 ? "DEPOSIT" : "INSTALMENT"),
    label: raw.label ?? (number === 0 ? "Deposit" : `Instalment ${number}`),
    dueDate: raw.dueDate ?? null,
    amountDue: num(first(raw.amountDue, raw.amount)) ?? 0,
    amountPaid: num(raw.amountPaid) ?? (upper(raw.status) === "PAID" ? num(first(raw.amountDue, raw.amount)) ?? 0 : 0),
    status: INSTALMENT_STATUS[upper(raw.status)] ?? (upper(raw.status) || "UPCOMING"),
    reference: raw.reference ?? "",
  };
};

/** A plot / plan from the backend → the shape every plan screen uses. */
const toPlan = (raw = {}) => {
  const property = raw.propertyId && typeof raw.propertyId === "object" ? raw.propertyId : raw.property ?? {};
  const place = placeOf(property.location ?? raw.location);
  const instalments = listOf(raw.instalments ?? raw.schedule ?? []).map(toInstalment).sort((a, b) => a.number - b.number);
  const total = num(first(raw.totalAmount, raw.totalPrice, raw.price, property.price)) ?? 0;
  const paid = num(first(raw.amountPaid, raw.totalPaid)) ?? instalments.reduce((t, i) => t + i.amountPaid, 0);
  const balance = num(first(raw.balance, raw.outstandingBalance, raw.outstanding)) ?? Math.max(0, total - paid);
  const next = instalments.find((i) => i.status !== "PAID" && i.status !== "AWAITING_VERIFICATION");
  const images = (property.images ?? []).map((x) => (typeof x === "string" ? x : x?.url)).filter(Boolean);
  const months = num(first(raw.durationMonths, raw.termMonths));
  return {
    id: idOf(raw),
    reference: raw.reference ?? raw.planNumber ?? (idOf(raw) ? `PLAN-${String(idOf(raw)).slice(-6).toUpperCase()}` : ""),
    type: upper(raw.planType ?? raw.type) === "OUTRIGHT" || months === 0 ? "OUTRIGHT" : "FLEX",
    status: PLAN_STATUS[upper(raw.status)] ?? (upper(raw.status) || "ACTIVE"),
    propertyId: idOf(raw.propertyId) ?? idOf(property),
    propertyName: nameOf(property, raw.propertyTitle ?? raw.propertyName ?? "Property"),
    propertyLocation: place.text,
    propertyType: property.propertyType ?? raw.propertyType ?? null,
    plotRef: raw.plotNumber ?? raw.plotRef ?? null,
    plotSize: num(first(raw.plotSize, property.plotSize)),
    propertyImage: images[0] ?? null,
    totalPrice: total,
    amountPaid: paid,
    balance,
    progressPct: total ? Math.round((paid / total) * 100) : 0,
    deposit: num(first(raw.depositAmount, raw.deposit)) ?? instalments.find((i) => i.number === 0)?.amountDue ?? null,
    monthly: num(first(raw.instalmentAmount, raw.monthlyAmount)) ?? instalments.find((i) => i.number > 0)?.amountDue ?? null,
    termMonths: months,
    frequency: String(raw.frequency ?? "monthly").toLowerCase(),
    instalments,
    nextInstalment: next ? { ...next, planId: idOf(raw) } : null,
    documents: listOf(raw.documents ?? []).map(toDocument),
    ownerName: raw.ownerName ?? null,
    allocatedAt: raw.allocatedAt ?? raw.allocationDate ?? null,
    titleDocument: raw.titleDocument ?? property.titleDocument ?? null,
    defaultCaseId: idOf(raw.defaultCaseId),
    createdAt: raw.createdAt ?? null,
  };
};

const RESERVATION_STATUS = { PENDING: "PENDING_CONFIRMATION", PENDING_CONFIRMATION: "PENDING_CONFIRMATION", ACTIVE: "CONFIRMED", CONFIRMED: "CONFIRMED", DECLINED: "DECLINED", REJECTED: "DECLINED", EXPIRED: "EXPIRED", CANCELLED: "CANCELLED", CANCELED: "CANCELLED", CONVERTED: "CONVERTED", COMPLETED: "CONVERTED" };

/**
 * A reservation (docs/reservation-workflow.html, "A reservation, as returned").
 * The server sends the amounts; if it doesn't, they're previewed from the
 * property's price and payment options so the screen still reads correctly.
 */
export const toReservation = (raw = {}) => {
  const property = raw.propertyId && typeof raw.propertyId === "object" ? raw.propertyId : raw.property ?? {};
  const place = placeOf(property.location);
  const status = RESERVATION_STATUS[upper(raw.status)] ?? (upper(raw.status) || "PENDING_CONFIRMATION");
  const months = num(first(raw.durationMonths, raw.termMonths)) ?? 0;
  const outright = upper(raw.paymentOption ?? raw.planType) === "OUTRIGHT" || !months;
  const plotsCount = num(first(raw.plotsCount, raw.plots, raw.plotCount)) ?? 1;
  const price = num(first(property.price, property.pricePerPlot));
  const preview = price != null ? reservationMaths(price, toPaymentOptions(property), outright ? "outright" : String(months), plotsCount) : null;
  const a = raw.amounts ?? raw.plan ?? {};
  const plotNumbers = Array.isArray(raw.plotNumbers) ? raw.plotNumbers : raw.plotNumber ? [raw.plotNumber] : [];
  const images = (property.images ?? []).map((x) => (typeof x === "string" ? x : x?.url)).filter(Boolean);
  return {
    id: idOf(raw),
    reference: raw.reference ?? (idOf(raw) ? `RSV-${String(idOf(raw)).slice(-6).toUpperCase()}` : ""),
    status,
    submittedAt: raw.submittedAt ?? raw.createdAt ?? null,
    respondBy: raw.respondBy ?? (status === "PENDING_CONFIRMATION" ? raw.expiresAt ?? null : null),
    confirmedAt: raw.confirmedAt ?? null,
    depositDueBy: raw.depositDueBy ?? (status === "CONFIRMED" ? raw.expiresAt ?? null : null),
    declineReason: raw.declineReason ?? (status === "DECLINED" ? raw.reason ?? "" : ""),
    expiredReason: upper(raw.expiredReason) || null,
    cancelledAt: raw.cancelledAt ?? null,
    companyName: raw.companyName ?? nameOf(raw.companyId, ""),
    plotsCount,
    plotNumbers,
    paymentOption: outright ? "OUTRIGHT" : "INSTALMENT",
    durationMonths: outright ? 0 : months,
    amounts: {
      total: num(first(a.total, a.totalAmount, raw.totalAmount)) ?? preview?.total ?? null,
      deposit: num(first(a.deposit, a.depositAmount)) ?? preview?.deposit ?? null,
      monthly: num(first(a.monthly, a.monthlyAmount)) ?? preview?.monthly ?? null,
      lastMonthly: num(a.lastMonthly) ?? preview?.lastMonthly ?? null,
    },
    planId: idOf(raw.planId),
    depositInstalmentId: idOf(raw.depositInstalmentId),
    nextOfKin: raw.nextOfKin ?? null,
    occupation: raw.occupation ?? "",
    notes: raw.notes ?? "",
    property: { id: idOf(property) ?? idOf(raw.propertyId), name: nameOf(property, raw.propertyTitle ?? "Property"), location: place.text, plotSize: num(property.plotSize), price, propertyType: property.propertyType ?? null, images },
  };
};

const PAYMENT_STATUS = { SUBMITTED: "PROCESSING", PENDING: "PROCESSING", UNDER_REVIEW: "PROCESSING", PROCESSING: "PROCESSING", QUERIED: "NEEDS_INFO", NEEDS_INFO: "NEEDS_INFO", VERIFIED: "COMPLETED", SUCCESS: "COMPLETED", SUCCESSFUL: "COMPLETED", PAID: "COMPLETED", COMPLETED: "COMPLETED", FAILED: "FAILED", REJECTED: "REJECTED", REVERSED: "REVERSED" };
const toTransaction = (raw = {}, source) => {
  const plan = raw.planId && typeof raw.planId === "object" ? raw.planId : {};
  const property = plan.propertyId && typeof plan.propertyId === "object" ? plan.propertyId : raw.propertyId && typeof raw.propertyId === "object" ? raw.propertyId : {};
  const method = upper(raw.method ?? raw.channel) || (source === "submission" ? "BANK_TRANSFER" : "CARD");
  const status = PAYMENT_STATUS[upper(raw.status)] ?? (source === "payment" ? "COMPLETED" : "PROCESSING");
  return {
    id: idOf(raw),
    source,
    date: raw.paidAt ?? raw.verifiedAt ?? raw.createdAt ?? null,
    planId: idOf(raw.planId),
    instalmentId: idOf(raw.instalmentId),
    propertyName: nameOf(property, raw.propertyTitle ?? raw.propertyName ?? "Property"),
    plotRef: raw.plotNumber ?? null,
    reference: raw.reference ?? raw.transactionReference ?? "",
    amount: num(raw.amount) ?? 0,
    method: method === "CARD" ? "CARD" : "BANK_TRANSFER",
    methodLabel: method === "CARD" ? (raw.last4 ? `Card ending ${raw.last4}` : "Card") : "Bank transfer",
    status,
    kind: upper(raw.kind ?? raw.type) || "INSTALMENT",
    typeLabel: raw.description ?? null,
    submittedAt: raw.createdAt ?? null,
    confirmedAt: raw.verifiedAt ?? raw.paidAt ?? null,
    payerName: raw.payerName ?? null,
    reason: raw.reason ?? "",
    question: status === "NEEDS_INFO" ? raw.reason ?? raw.note ?? "" : "",
    proofUrl: raw.proofUrl ?? null,
  };
};

const DOC_CATEGORY = { TITLE_DOC: "OWNERSHIP", DEED: "OWNERSHIP", SURVEY: "OWNERSHIP", ALLOCATION: "OWNERSHIP", OWNERSHIP: "OWNERSHIP", CONTRACT: "AGREEMENT", AGREEMENT: "AGREEMENT", OFFER_LETTER: "AGREEMENT", RECEIPT: "RECEIPT", INVOICE: "RECEIPT" };
function toDocument(raw = {}) {
  const type = upper(raw.type ?? raw.kind ?? raw.category);
  const name = raw.name ?? raw.fileName ?? "Document";
  return {
    id: idOf(raw),
    name,
    kind: type.toLowerCase(),
    category: DOC_CATEGORY[type] ?? (/receipt|invoice/i.test(name) ? "RECEIPT" : /agreement|contract|offer/i.test(name) ? "AGREEMENT" : "OWNERSHIP"),
    status: { AVAILABLE: "READY", READY: "READY", UPLOADED: "READY", PROCESSING: "PROCESSING", PENDING: "NOT_AVAILABLE", NOT_AVAILABLE: "NOT_AVAILABLE" }[upper(raw.status)] ?? (raw.url ? "READY" : "NOT_AVAILABLE"),
    propertyName: nameOf(raw.propertyId, raw.propertyName ?? ""),
    plotRef: raw.plotNumber ?? null,
    fileType: (String(raw.url ?? name).split(".").pop() || "pdf").slice(0, 4),
    sizeBytes: num(raw.size ?? raw.sizeBytes),
    addedAt: raw.createdAt ?? raw.uploadedAt ?? null,
  };
}

const KYC_STATUS = { NOT_SUBMITTED: "NOT_STARTED", NOT_STARTED: "NOT_STARTED", NONE: "NOT_STARTED", PENDING: "PENDING", SUBMITTED: "PENDING", QUERIED: "PENDING", APPROVED: "VERIFIED", VERIFIED: "VERIFIED", REJECTED: "FAILED", FAILED: "FAILED", RESTRICTED: "RESTRICTED" };
const ALL_KYC_FIELDS = { idNumber: true, idDocument: true, selfie: true, dateOfBirth: false, address: true };

const getPortfolioRaw = () => data(api.get("/client/portfolio"));
const getPaymentsRaw = () => data(api.get("/client/payments"));
const listTransactions = async () => {
  const body = await getPaymentsRaw();
  const payments = listOf(body?.payments ?? []).map((p) => toTransaction(p, "payment"));
  // A verified submission usually also appears as a payment: keep the submissions that aren't
  const submissions = listOf(body?.submissions ?? []).map((s) => toTransaction(s, "submission")).filter((s) => s.status !== "COMPLETED" || !payments.length);
  return [...payments, ...submissions].sort((a, b) => new Date(b.date ?? 0) - new Date(a.date ?? 0));
};

export const clientApi = {
  // ---- Dashboard / My properties ----
  async getPortfolio() {
    const [body, kyc] = await Promise.all([getPortfolioRaw(), clientApi.getKycStatus().catch(() => null)]);
    const plans = listOf(body?.plots ?? body?.plans ?? []).map(toPlan);
    const upcoming = plans.flatMap((p) => p.instalments.filter((i) => i.status !== "PAID").map((i) => ({ ...i, planId: p.id, propertyName: p.propertyName })))
      .sort((a, b) => new Date(a.dueDate ?? 0) - new Date(b.dueDate ?? 0));
    return {
      kycStatus: kyc?.status ?? "NOT_STARTED",
      summary: body?.summary ?? null,
      plans,
      reservations: listOf(body?.reservations ?? []).map(toReservation),
      leads: listOf(body?.leads ?? []),
      totals: { paid: num(body?.summary?.totalPaid) ?? plans.reduce((t, p) => t + p.amountPaid, 0), balance: plans.reduce((t, p) => t + p.balance, 0) },
      nextPayment: upcoming[0] ?? plans.find((p) => p.nextInstalment)?.nextInstalment ?? null,
      overdue: upcoming.filter((i) => i.status === "OVERDUE").length,
      openSubmissions: [],
      defaultCases: [],
      documentsReady: null,
    };
  },

  // ---- Browse (✅ live) ----
  getAvailableProperties: () => publicApi.getProperties(),
  getProperty: (id) => publicApi.getProperty(id),

  // ---- Reserve (docs/reservation-workflow.html) ----
  // The payment options come with the property (GET /public/properties/:id → paymentOptions).
  /**
   * POST /properties/:id/reservation
   *   { plotsCount, paymentOption: OUTRIGHT | INSTALMENT, durationMonths, nextOfKin { name, phone, relationship }, occupation, notes, leadPartnerId? }
   * 403 = identity not verified, 409 = not enough plots / already reserved.
   * The server sets every price; nothing about money is sent from here.
   */
  async requestReservation(propertyId, body) {
    const res = await data(api.post(`/properties/${propertyId}/reservation`, body));
    const raw = res?.reservation ?? res;
    return idOf(raw) ? toReservation(raw) : { id: null, ...raw };
  },
  getReservation: async (id) => toReservation(await data(api.get(`/reservations/${id}`))),
  /** Free while pending or confirmed (before the deposit is verified). */
  cancelReservation: (id, { reason } = {}) => data(api.post(`/reservations/${id}/cancel`, reason ? { reason } : {})),

  // ---- Plans ----
  getPlan: async (id) => toPlan(await data(api.get(`/plans/${id}`))),

  // ---- Payments ----
  async getPayments() {
    const transactions = await listTransactions();
    const completed = transactions.filter((t) => t.status === "COMPLETED");
    const pending = transactions.filter((t) => t.status === "PROCESSING");
    let nextDue = null;
    try {
      const next = (await clientApi.getPortfolio()).nextPayment;
      if (next) nextDue = { dueDate: next.dueDate, amount: next.amountDue - (next.amountPaid ?? 0), propertyName: next.propertyName };
    } catch { /* the stat card just shows "–" */ }
    return {
      summary: {
        totalPaid: completed.reduce((t, x) => t + x.amount, 0),
        pending: pending.reduce((t, x) => t + x.amount, 0),
        pendingCount: pending.length,
        lastVerified: completed[0] ? { date: completed[0].date, amount: completed[0].amount, propertyName: completed[0].propertyName } : null,
        nextDue,
      },
      transactions,
    };
  },
  /** No single-payment route: find it in the list (by id or reference). */
  async getPayment(id) {
    const found = (await listTransactions()).find((t) => String(t.id) === String(id) || t.reference === id);
    if (!found) throw Object.assign(new Error("Payment not found."), { response: { status: 404, data: { message: "Payment not found. If you just paid, it can take a minute to appear." } } });
    return found;
  },
  getReceiptUrl: () => notOnServer("Downloading payment receipts"),
  async getPaymentInstructions(instalmentId) {
    const raw = await data(api.get(`/instalments/${instalmentId}/payment-instructions`));
    const inst = toInstalment(raw?.instalment ?? raw);
    const plan = raw?.plan ? toPlan(raw.plan) : null;
    // Bank transfer only for now (decided 7 Dec 2026): card waits for the Paystack webhook.
    const methods = raw?.methods ?? raw?.channels ?? (upper(raw?.mode) === "GATEWAY" ? ["CARD"] : ["BANK_TRANSFER"]);
    return {
      instalment: { ...inst, id: inst.id ?? instalmentId },
      plan: {
        id: plan?.id ?? idOf(raw?.planId), reservationId: idOf(raw?.reservationId), propertyName: plan?.propertyName ?? raw?.propertyName ?? "Property",
        propertyLocation: plan?.propertyLocation ?? "", plotRef: plan?.plotRef, plotSize: plan?.plotSize, reference: plan?.reference ?? "",
        planLabel: plan?.termMonths ? `${plan.termMonths}-month Flex Plan` : "", totalPrice: plan?.totalPrice ?? 0, amountPaid: plan?.amountPaid ?? 0,
        balance: plan?.balance ?? 0, depositPct: num(raw?.depositPct), instalmentCount: plan?.instalments.filter((i) => i.number > 0).length || null,
      },
      amountDue: num(first(raw?.amountDue, raw?.amount)) ?? inst.amountDue - inst.amountPaid,
      fee: num(raw?.fee) ?? 0,
      methods: methods.map(upper).map((m) => (m === "BANK" ? "BANK_TRANSFER" : m)),
      reference: raw?.reference ?? inst.reference ?? "",
      bankAccounts: listOf(raw?.bankAccounts ?? raw?.accounts ?? (raw?.bankDetails ? [raw.bankDetails] : [])),
      reviewDays: num(raw?.reviewDays) ?? 2,
      pendingSubmission: raw?.pendingSubmission ?? null,
      openQuestion: raw?.openQuestion ?? null,
    };
  },
  /** Card: POST /instalments/:id/checkout { channel: "CARD" }. Opens whatever checkout link comes back. */
  async startGatewayCheckout(instalmentId) {
    const res = await data(api.post(`/instalments/${instalmentId}/checkout`, { channel: "CARD", callbackUrl: `${window.location.origin}/clients/payments/return` }));
    return { ...res, checkoutUrl: res?.checkoutUrl ?? res?.authorizationUrl ?? res?.authorization_url ?? res?.paymentUrl ?? res?.link ?? null };
  },
  /** Bank transfer: upload the receipt, then POST /payment-submissions { amount, reference, proofUrl, instalmentId, planId, notes }. */
  async submitPayment(instalmentId, { receiptFile, amountClaimed, transferRef, datePaid, payerName, paidByOther, otherName, relationship, bank, planId }) {
    const { url } = await uploadProtectedFile(api, receiptFile, "receipt");
    const notes = [`Paid ${String(datePaid).slice(0, 10)} from ${bank}`, `Account name: ${payerName}`, paidByOther ? `Paid by ${otherName} (${relationship})` : ""].filter(Boolean).join(". ");
    const res = await data(api.post("/payment-submissions", { amount: Number(amountClaimed), reference: transferRef.trim(), proofUrl: url, instalmentId, ...(planId ? { planId } : {}), notes }));
    return { ...res, id: idOf(res) ?? res?.paymentId ?? null };
  },

  // ---- Identity check (KYC) ----
  async getKycStatus() {
    const raw = await data(api.get("/kyc/status"));
    const latest = raw?.latest ?? raw?.submission ?? null;
    return {
      status: KYC_STATUS[upper(raw?.status ?? raw?.kycStatus)] ?? (upper(raw?.status) || "NOT_STARTED"),
      flags: num(raw?.flags) ?? 0,
      maxFlags: num(raw?.maxFlags) ?? 3,
      requirements: raw?.requirements && !Array.isArray(raw.requirements) ? raw.requirements : ALL_KYC_FIELDS,
      latest: latest ? { ...latest, submittedAt: latest.submittedAt ?? latest.createdAt, notes: latest.notes ?? latest.reviewNotes ?? "" } : null,
    };
  },
  /** Files go to Cloudinary first (signed, private); then POST /kyc/submissions { idType, idNumber, documentUrl, selfieUrl, address }. */
  async submitKyc({ idType, idNumber, address, dateOfBirth, idDocument, selfie }) {
    const [doc, face] = await Promise.all([idDocument ? uploadProtectedFile(api, idDocument, "kyc") : null, selfie ? uploadProtectedFile(api, selfie, "kyc") : null]);
    return data(api.post("/kyc/submissions", { idType, idNumber, address, ...(dateOfBirth ? { dateOfBirth } : {}), ...(doc ? { documentUrl: doc.url } : {}), ...(face ? { selfieUrl: face.url } : {}) }));
  },

  // ---- Documents ----
  getDocuments: async () => listOf(await data(api.get("/client/documents"))).map(toDocument),
  /** No single-document route: find it in the list. */
  async getDocument(id) {
    const found = (await clientApi.getDocuments()).find((d) => String(d.id) === String(id));
    if (!found) throw Object.assign(new Error("Document not found."), { response: { status: 404, data: { message: "Document not found." } } });
    return found;
  },
  getDownloadUrl: async (id) => {
    const res = await data(api.get(`/documents/${id}/download-url`));
    return { ...res, url: res?.url ?? res?.downloadUrl ?? res?.signedUrl ?? null };
  },

  // ---- Notifications (❌ not on the server yet) ----
  getNotifications: () => notOnServer("Notifications"),
  getUnreadCount: () => notOnServer("Notifications"),
  markNotificationRead: () => notOnServer("Notifications"),
  markAllNotificationsRead: () => notOnServer("Notifications"),

  // ---- Default case (missed payments) ----
  getDefaultCase: (id) => data(api.get(`/default-cases/${id}`)),
  chooseDefaultOption: (id, { option, notes }) => data(api.post(`/default-cases/${id}/choose`, { option, notes })),

  // ---- Feedback: GET /feedback is the client's own list; POST { subject, message, rating, companyId } ----
  getMyFeedback: async () =>
    listOf(await data(api.get("/feedback"))).map((f) => ({ id: idOf(f), channel: upper(f.channel) || "PRIVATE", targetName: f.subject ?? "", body: f.message ?? f.body ?? "", rating: num(f.rating), createdAt: f.createdAt, status: f.status, response: f.response ?? "" })),
  submitFeedback: ({ channel, targetName, rating, body, companyId }) =>
    data(api.post("/feedback", { subject: [channel, targetName].filter(Boolean).join(": "), message: body, ...(rating ? { rating } : {}), ...(companyId ? { companyId } : {}), channel })),
};
