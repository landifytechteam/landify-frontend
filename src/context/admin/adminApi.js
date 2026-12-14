import api, { refreshAccessToken } from "../../api/axios";
import { toProperty } from "../public/publicApi";
import { toApiPropertyType } from "../../data/landing";
import { listingStage } from "../../api/listingStage";
import { userFromToken } from "../../utils/jwt";
import { data, first, idOf, listOf, matches, nameOf, notOnServer, num, paginate, placeOf, upper } from "../../api/shape";
import { UPLOAD_FOLDERS, uploadPublicFile } from "../../api/cloudinary";
import { toBankAccount, toReservation } from "../client/clientApi";

// ---------------------------------------------------------------------------
// EVERY Company Admin request lives here. Pages import `adminApi` only.
// ✅ ALL LIVE (28 Nov 2026), no mock data. Needs a Company Admin whose account
// is linked to a company (see onboardCompany below), else 403 "Company context required".
//
// The backend documents its request bodies but few response fields, so each
// mapper below turns what comes back into the shape the pages use, accepting the
// usual field names. If a screen shows "–" where data exists, log the raw
// response and add the backend's field name here. Nowhere else.
//
// ❌ Not on the backend yet: company settings + collection accounts, and buyer
//    subscriptions (the backend's /subscriptions is the company's Landify plan).
// The company always comes from the session, never from the URL or body (p.5).
// ---------------------------------------------------------------------------

// The Company Admin workspace routes are only deployed under /company-admin/
// (the short copies in the Swagger, e.g. /projects or /clients, answer "Route not found").
// Properties, leads and inspections are the exception: /properties, /leads, /inspections.
const CA = "/company-admin";

// ---- Properties ------------------------------------------------------------------

// The listing's stage (Draft → Pending → Approved → Published): see api/listingStage.js.
// A listing with no stage recorded counts as a Draft, never as Published.
const lifecycleOf = listingStage;
const AVAILABILITY = ["AVAILABLE", "RESERVED", "SOLD"];

const toDocument = (d = {}) => ({
  id: idOf(d),
  kind: String(d.type ?? d.kind ?? "other").toLowerCase(),
  name: d.name ?? d.fileName ?? "Document",
  url: d.url ?? null,
  status: upper(d.status) || "UPLOADED",
});

// Reuse the public mapper and add the admin-only fields.
const toAdminProperty = (raw = {}) => {
  const p = toProperty(raw);
  const lifecycle = lifecycleOf(raw);
  const availability = AVAILABILITY.includes(upper(raw.status)) ? upper(raw.status) : upper(raw.availability) || "AVAILABLE";
  return {
    ...p,
    projectId: idOf(raw.projectId),
    projectName: nameOf(raw.projectId, raw.projectName ?? "No project"),
    size: p.plotSize,
    plotsTotal: raw.totalPlots ?? raw.plotsTotal ?? p.plotsAvailable,
    plotsAvailable: p.plotsAvailable,
    lifecycleState: lifecycle,
    isPublished: lifecycle === "PUBLISHED",
    availability,
    gpsLat: raw.gpsLat ?? raw.location?.coordinates?.[1] ?? null,
    gpsLng: raw.gpsLng ?? raw.location?.coordinates?.[0] ?? null,
    image: p.images[0],
    // The company's own photos and designs (the placeholder isn't one of them)
    photos: p.hasPhoto ? p.images : [],
    features: raw.features ?? [],
    tags: raw.tags ?? [],
    insights: raw.insights ?? "",
    documents: (raw.documents ?? []).map(toDocument),
    history: (raw.history ?? raw.approvalHistory ?? raw.moderationHistory ?? []).map((h) => ({ at: h.at ?? h.createdAt ?? h.date, action: h.action ?? h.status ?? "", by: h.by ?? nameOf(h.actor, ""), notes: h.notes ?? h.reason ?? "" })),
    rejectionReason: raw.rejectionReason ?? raw.moderationNotes ?? "",
    hasDeposit: Boolean(raw.hasDeposit),
    paymentOptions: p.paymentOptions,
    // Where buyers of this property pay (manual payments, 8 Dec 2026)
    bankAccounts: listOf(raw.bankAccounts ?? []).map(toBankAccount).filter((a) => a.accountNumber),
  };
};

/**
 * The editor's form → the backend's body:
 *   { title, description, price, location: { address, city, state }, propertyType, status }
 * The extra fields (plots, size, features…) aren't in the documented schema yet;
 * they're sent anyway so nothing is lost once the backend stores them.
 */
const toApiProperty = (form) => ({
  title: form.name,
  description: form.description,
  price: form.price,
  location: { address: form.address, city: form.city, state: form.state }, // all three required by the backend
  propertyType: toApiPropertyType(form.propertyType),
  plotSize: form.size,
  totalPlots: form.plotsTotal,
  // How buyers can pay (agreed 8 Dec 2026): { allowOutright, plans: [{ months: 3|6|9|12, price, initialDeposit }] } (₦ per plot)
  ...(form.paymentOptions ? { paymentOptions: form.paymentOptions } : {}),
  features: form.features,
  tags: form.tags,
  insights: form.insights,
  gpsLat: form.gpsLat,
  gpsLng: form.gpsLng,
  // Photos and designs, cover first. POST/PATCH /properties store `images: string[]` (Swagger, 2 Dec 2026).
  images: form.photos ?? [],
  ...(form.projectId ? { projectId: form.projectId } : {}),
});

// GET /properties filters by status, propertyType and city only; the rest is done here.
const filterProperties = (items, { search, state, projectId } = {}) =>
  items
    .filter((p) => matches(search, p.name, p.city, p.state))
    .filter((p) => !state || p.lifecycleState === state)
    .filter((p) => !projectId || String(p.projectId) === String(projectId));

const getProperty = async (id) => toAdminProperty(await data(api.get(`/properties/${id}`)));
// The lifecycle routes answer with a message only, so read the listing again afterwards
const lifecycleAction = (action) => async (id, body = {}) => {
  await data(api.post(`${CA}/properties/${id}/${action}`, body));
  return getProperty(id);
};

// ---- Projects ----------------------------------------------------------------------
const toProject = (raw = {}) => {
  const place = placeOf(raw.location);
  return {
    id: idOf(raw),
    name: raw.name ?? "",
    code: raw.code ?? "",
    description: raw.description ?? "",
    status: raw.status ?? "ACTIVE",
    location: place.text,
    corridor: raw.corridor ?? "",
    launchDate: raw.launchDate ?? null,
    basePrice: num(raw.basePrice),
    appreciationRate: num(raw.appreciationRate),
    propertyCount: num(first(raw.propertyCount, raw.propertiesCount)) ?? 0,
    plotCount: num(first(raw.plotCount, raw.totalPlots)) ?? 0,
    plotsAvailable: num(first(raw.plotsAvailable, raw.availablePlots)),
    photos: (raw.images ?? []).map((i) => (typeof i === "string" ? i : i?.url)).filter(Boolean),
  };
};
// The form has one "Lekki, Lagos" location field; the backend wants { address, city, state }
const toApiProject = (body) => {
  const place = placeOf(body.location);
  const { photos, ...rest } = body;
  return { ...rest, images: photos ?? [], location: { address: body.location ?? "", city: place.city, state: place.state } };
};

// ---- Clients, partners, payments, KYC, defaults, feedback, imports ------------------
const personName = (x) => nameOf(x, "");
const toClient = (raw = {}) => ({
  id: idOf(raw),
  fullName: raw.fullName ?? personName(raw.userId) ?? "",
  email: raw.email ?? raw.userId?.email ?? "",
  phone: raw.phone ?? raw.userId?.phone ?? "",
  status: upper(raw.status) || "ACTIVE",
  kycStatus: upper(raw.kycStatus) || null,
  assignedPartnerId: idOf(raw.partnerId ?? raw.assignedPartnerId),
  partnerName: personName(raw.partnerId) || raw.partnerName || null,
  plans: num(first(raw.plansCount, raw.plans?.length, raw.plans)) ?? 0,
  amountPaid: num(raw.amountPaid ?? raw.totalPaid) ?? 0,
  balance: num(raw.balance ?? raw.outstanding) ?? 0,
  createdAt: raw.createdAt ?? null,
});

// ---- Reservations (docs/reservation-workflow.html) ----
const toAdminReservation = (raw = {}) => {
  const r = toReservation(raw);
  const client = raw.clientId && typeof raw.clientId === "object" ? raw.clientId : raw.userId && typeof raw.userId === "object" ? raw.userId : raw.client ?? {};
  const partner = raw.partnerId && typeof raw.partnerId === "object" ? raw.partnerId : raw.partner ?? raw.leadPartnerId ?? null;
  return {
    ...r,
    clientId: idOf(client) ?? idOf(raw.clientId ?? raw.userId),
    clientName: client.fullName ?? (personName(client) || raw.clientName || "Client"),
    clientEmail: client.email ?? raw.clientEmail ?? "",
    clientPhone: client.phone ?? raw.clientPhone ?? "",
    clientKyc: upper(client.kycStatus ?? raw.kycStatus) || null,
    partnerName: partner && typeof partner === "object" ? personName(partner) || partner.fullName || null : null,
    freePlotNumbers: Array.isArray(raw.freePlotNumbers) ? raw.freePlotNumbers : Array.isArray(raw.availablePlotNumbers) ? raw.availablePlotNumbers : [],
  };
};

const yesNo = (v) => (typeof v === "boolean" ? v : null);
const PARTNER_STATUS = { PENDING: "APPLIED", APPLIED: "APPLIED", INVITED: "INVITED", ACTIVE: "ACTIVE", APPROVED: "ACTIVE", SUSPENDED: "SUSPENDED" };
const toPartner = (raw = {}) => {
  const user = raw.userId && typeof raw.userId === "object" ? raw.userId : raw.partnerId && typeof raw.partnerId === "object" ? raw.partnerId : raw.user ?? {};
  const bank = raw.payoutBank ?? user.payoutBank ?? {};
  const kyc = upper(raw.kycStatus ?? user.kycStatus) || null;
  return {
    id: idOf(raw),
    userId: idOf(user) ?? idOf(raw.userId),
    fullName: raw.fullName ?? user.fullName ?? "",
    email: raw.email ?? user.email ?? "",
    phone: raw.phone ?? user.phone ?? "",
    status: PARTNER_STATUS[upper(raw.status)] ?? upper(raw.status),
    role: raw.role ?? "SALES_PARTNER",
    clients: num(raw.clientsCount ?? raw.clients) ?? 0,
    sales: num(raw.salesCount ?? raw.sales) ?? 0,
    appliedAt: raw.appliedAt ?? raw.createdAt ?? null,
    joinedAt: raw.approvedAt ?? raw.joinedAt ?? null,
    statusReason: raw.statusReason ?? raw.reason ?? "",
    commissionEarned: num(raw.commissionEarned ?? raw.totalEarned) ?? 0,
    accountName: bank.accountName ?? raw.accountName ?? "",
    idType: raw.idType ?? raw.kyc?.idType ?? "",
    // The live list doesn't send onboarding checks yet: null means "not checked", never "failed".
    checks: {
      bankNameMatch: yesNo(raw.checks?.bankNameMatch ?? raw.bankNameMatch),
      idVerified: yesNo(raw.checks?.idVerified ?? raw.idVerified) ?? (kyc ? kyc === "VERIFIED" || kyc === "APPROVED" : null),
    },
  };
};

const SUBMISSION_STATUS = { PENDING: "SUBMITTED", SUBMITTED: "SUBMITTED", UNDER_REVIEW: "UNDER_REVIEW", QUERIED: "NEEDS_INFO", NEEDS_INFO: "NEEDS_INFO", VERIFIED: "VERIFIED", APPROVED: "VERIFIED", REJECTED: "REJECTED", REVERSED: "REVERSED" };
const REVIEW_DAYS = 2;
const toSubmission = (raw = {}) => {
  const status = SUBMISSION_STATUS[upper(raw.status)] ?? upper(raw.status);
  const submittedAt = raw.submittedAt ?? raw.createdAt ?? null;
  const inst = raw.instalmentId && typeof raw.instalmentId === "object" ? raw.instalmentId : {};
  const plan = raw.planId && typeof raw.planId === "object" ? raw.planId : {};
  const open = status === "SUBMITTED" || status === "UNDER_REVIEW";
  return {
    id: idOf(raw),
    status,
    clientId: idOf(raw.clientId ?? raw.userId),
    clientName: personName(raw.clientId) || personName(raw.userId) || raw.clientName || "Client",
    planId: idOf(raw.planId),
    instalmentId: idOf(raw.instalmentId),
    propertyName: nameOf(plan.propertyId, raw.propertyName ?? raw.propertyTitle ?? ""),
    instalmentLabel: inst.label ?? raw.instalmentLabel ?? "",
    reference: inst.reference ?? raw.instalmentReference ?? "",
    transferRef: raw.reference ?? raw.transferRef ?? "",
    amountClaimed: num(raw.amount ?? raw.amountClaimed) ?? 0,
    amountReceived: num(raw.amountReceived),
    amountDue: num(inst.amountDue) ?? num(raw.amountDue) ?? 0,
    dueDate: inst.dueDate ?? raw.dueDate ?? null,
    datePaid: raw.datePaid ?? submittedAt,
    payerName: raw.payerName ?? "",
    bank: raw.bank ?? "",
    receiptUrl: raw.proofUrl ?? raw.receiptUrl ?? null,
    receiptName: raw.receiptName ?? (raw.proofUrl ? String(raw.proofUrl).split("/").pop() : ""),
    notes: raw.notes ?? raw.note ?? "",
    question: raw.question ?? (status === "NEEDS_INFO" ? raw.reason ?? raw.note ?? "" : ""),
    reason: status === "REJECTED" || status === "REVERSED" ? raw.reason ?? "" : "",
    submittedAt,
    receivedAt: raw.receivedAt ?? raw.verifiedAt ?? null,
    overdue: open && submittedAt ? Date.now() - new Date(submittedAt).getTime() > REVIEW_DAYS * 86400000 : false,
    duplicate: Boolean(raw.duplicate),
  };
};

const KYC_STATUS = { PENDING: "PENDING", SUBMITTED: "PENDING", APPROVED: "VERIFIED", VERIFIED: "VERIFIED", REJECTED: "FAILED", FAILED: "FAILED", QUERIED: "PENDING", RESTRICTED: "RESTRICTED" };
const toKyc = (raw = {}) => ({
  id: idOf(raw),
  status: KYC_STATUS[upper(raw.status)] ?? upper(raw.status),
  clientId: idOf(raw.clientId ?? raw.userId),
  clientName: personName(raw.clientId) || personName(raw.userId) || raw.clientName || "Client",
  clientEmail: raw.clientId?.email ?? raw.userId?.email ?? raw.clientEmail ?? "",
  idType: raw.idType ?? "",
  idNumber: raw.idNumber ?? "",
  documentUrl: raw.documentUrl ?? null,
  selfieUrl: raw.selfieUrl ?? null,
  address: raw.address ?? "",
  flags: num(raw.flags) ?? 0,
  notes: raw.notes ?? "",
  autoCheck: raw.autoCheck ?? "",
  submittedAt: raw.submittedAt ?? raw.createdAt ?? null,
});

const toDefaultCase = (raw = {}) => ({
  ...raw,
  id: idOf(raw),
  stage: upper(raw.stage ?? raw.status) || "OVERDUE",
  clientName: personName(raw.clientId) || raw.clientName || "Client",
  option: raw.option ?? raw.chosenOption ?? null,
  plan: raw.planId && typeof raw.planId === "object" ? raw.planId : raw.plan ?? null,
  windowEndsAt: raw.windowEndsAt ?? raw.deadline ?? null,
});

const toFeedback = (raw = {}) => ({
  id: idOf(raw),
  channel: upper(raw.channel) || "PRIVATE",
  subject: raw.subject ?? "",
  body: raw.message ?? raw.body ?? "",
  rating: num(raw.rating),
  authorName: personName(raw.userId) || personName(raw.clientId) || raw.authorName || "Client",
  targetName: raw.targetName ?? raw.subject ?? "",
  status: upper(raw.status) || "NEW",
  read: raw.read ?? !["NEW", "OPEN", "UNREAD", ""].includes(upper(raw.status)),
  response: raw.response ?? "",
  createdAt: raw.createdAt ?? null,
});

const toImport = (raw = {}) => ({
  id: idOf(raw),
  fileName: raw.fileName ?? raw.sourceName ?? `${String(raw.entityType ?? "data").toLowerCase()} import`,
  kind: String(raw.entityType ?? raw.kind ?? "").toLowerCase(),
  rows: num(raw.totalRows ?? raw.rows?.length ?? raw.rowCount) ?? 0,
  imported: num(raw.importedRows ?? raw.successCount ?? raw.imported) ?? 0,
  status: upper(raw.status) || "COMPLETED",
  errors: raw.errors ?? [],
  createdAt: raw.createdAt ?? null,
});

/** A small CSV reader for the import screen (quoted values with commas are supported). */
function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/).filter((l) => l.trim())) {
    const cells = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) { cells.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    cells.push(cur.trim());
    rows.push(cells);
  }
  const [headers = [], ...body] = rows;
  return body.map((cells) => Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""])));
}

// ---- The API -----------------------------------------------------------------------

const getSubmissions = async () => listOf(await data(api.get(`${CA}/payment-submissions`))).map(toSubmission);

export const adminApi = {
  /**
   * Dashboard. GET /company-admin/overview isn't deployed yet, so it's built
   * from the live lists (properties, clients, partners, payments, KYC, defaults, feedback).
   */
  async getOverview() {
    const safe = (p) => p.catch(() => []);
    const [props, clients, partners, subs, kyc, defaults, feedback] = await Promise.all([
      data(api.get("/properties")).then((b) => listOf(b).map(toAdminProperty)),
      safe(data(api.get(`${CA}/clients`)).then((b) => listOf(b).map(toClient))),
      safe(data(api.get(`${CA}/partners`)).then((b) => listOf(b).map(toPartner))),
      safe(getSubmissions()),
      safe(data(api.get(`${CA}/kyc/submissions`)).then((b) => listOf(b).map(toKyc))),
      safe(data(api.get(`${CA}/default-cases`)).then((b) => listOf(b).map(toDefaultCase))),
      safe(data(api.get(`${CA}/feedback`)).then((b) => listOf(b).map(toFeedback))),
    ]);
    const count = (state) => props.filter((p) => p.lifecycleState === state).length;
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const open = (s) => s.status === "SUBMITTED" || s.status === "UNDER_REVIEW";
    return {
      listings: { draft: count("DRAFT"), pending: count("PENDING_APPROVAL"), approved: count("APPROVED"), published: count("PUBLISHED"), rejected: count("REJECTED") },
      clients: { total: clients.length, active: clients.filter((c) => c.status === "ACTIVE").length },
      payments: {
        toVerify: subs.filter(open).length,
        overdueReviews: subs.filter((s) => s.overdue).length,
        collectedThisMonth: subs.filter((s) => s.status === "VERIFIED" && new Date(s.receivedAt ?? s.submittedAt).getTime() >= monthStart).reduce((t, s) => t + (s.amountReceived ?? s.amountClaimed), 0),
        overdueInstalments: null, // no route lists a company's instalments yet
      },
      kycToReview: kyc.filter((k) => k.status === "PENDING").length,
      partnersToApprove: partners.filter((p) => p.status === "APPLIED").length,
      openDefaults: defaults.filter((d) => d.stage !== "RESOLVED").length,
      unreadFeedback: feedback.filter((f) => !f.read).length,
      paymentMode: null, // company settings aren't on the backend yet
      recentSubscriptions: [], // no buyer-subscriptions list yet
    };
  },
  /** Sidebar counts. GET /company-admin/badges isn't deployed, so they come from the overview. */
  async getBadgeCounts() {
    const o = await adminApi.getOverview();
    return { payments: o.payments.toVerify, kyc: o.kycToReview, partners: o.partnersToApprove, defaults: o.openDefaults, feedback: o.unreadFeedback,
      // Listings waiting on the company: approved by Landify (ready to publish) or sent back with notes
      listings: o.listings.approved + o.listings.rejected };
  },

  /**
   * Is Landify letting this company list yet? The Super Admin approves companies
   * (PATCH /super-admin/companies/:id/approve). The status comes back on
   * GET /company-admin/subscriptions as `companyStatus`: UNDER_REVIEW | APPROVED | REJECTED.
   */
  async getCompanyStatus() {
    const body = await data(api.get(`${CA}/subscriptions`));
    const status = upper(body?.companyStatus ?? body?.company?.status ?? body?.status);
    return { status: ["APPROVED", "UNDER_REVIEW", "REJECTED"].includes(status) ? status : "UNDER_REVIEW", reason: body?.statusReason ?? body?.rejectionReason ?? body?.reason ?? "" };
  },

  // ---- Projects ----
  getProjects: async () => listOf(await data(api.get(`${CA}/projects`))).map(toProject),
  createProject: async (body) => toProject(await data(api.post(`${CA}/projects`, toApiProject(body)))),
  updateProject: async (id, body) => {
    await data(api.patch(`${CA}/projects/${id}`, toApiProject(body)));
    return { id, ...body };
  },
  deleteProject: (id) => data(api.delete(`${CA}/projects/${id}`)),

  // ---- Properties ----
  getProperties: async (filters) => filterProperties(listOf(await data(api.get("/properties"))).map(toAdminProperty), filters),
  getProperty,
  createProperty: async (body) => toAdminProperty(await data(api.post("/properties", toApiProperty(body)))),
  updateProperty: async (id, body) => toAdminProperty(await data(api.patch(`/properties/${id}`, toApiProperty(body)))),
  removeProperty: (id) => data(api.delete(`/properties/${id}`)),
  submitProperty: lifecycleAction("submit"),
  withdrawProperty: lifecycleAction("withdraw"),
  publishProperty: lifecycleAction("publish"),
  archiveProperty: lifecycleAction("archive"),
  /** A listing or project photo/design → its Cloudinary URL (public upload, landify/properties). */
  uploadImage: async (file) => (await uploadPublicFile(file, UPLOAD_FOLDERS.properties)).url,
  /** Upload to Cloudinary, then attach it: POST …/documents { title, url, fileKey, docType }. */
  async addPropertyDocument(id, { kind, file }) {
    const { url, publicId } = await uploadPublicFile(file, UPLOAD_FOLDERS.properties, { resourceType: "auto" });
    await data(api.post(`${CA}/properties/${id}/documents`, { title: file.name, url, ...(publicId ? { fileKey: publicId } : {}), docType: upper(kind) }));
    return { id: null, kind, name: file.name, url, status: "UPLOADED" };
  },
  /** The property's bank accounts for buyers' transfers: PATCH /properties/:id { bankAccounts: [{ bankName, accountName, accountNumber }] }. */
  updateBankAccounts: async (id, accounts) =>
    toAdminProperty(await data(api.patch(`/properties/${id}`, { bankAccounts: accounts.map(({ bankName, accountName, accountNumber }) => ({ bankName, accountName, accountNumber })) }))),
  removePropertyDocument: (id, documentId) => data(api.delete(`${CA}/properties/${id}/documents`, { params: { documentId }, data: { documentId } })),

  // ---- Clients ----
  async getClients(params = {}) {
    const [clients, partners] = await Promise.all([
      data(api.get(`${CA}/clients`)).then((b) => listOf(b).map(toClient)),
      data(api.get(`${CA}/partners`)).then((b) => listOf(b).map(toPartner)).catch(() => []),
    ]);
    const list = clients
      .filter((c) => matches(params.search, c.fullName, c.email, c.phone))
      .filter((c) => !params.status || c.status === params.status)
      .filter((c) => !params.partnerId || (params.partnerId === "none" ? !c.assignedPartnerId : c.assignedPartnerId === params.partnerId));
    return { ...paginate(list, params), partners: partners.filter((p) => p.status === "ACTIVE").map((p) => ({ value: p.userId ?? p.id, label: p.fullName })) };
  },
  // ---- Reservations / purchases (❌ not on the server yet; spec: docs/reservation-workflow.html) ----
  // No confirm/decline (8 Dec 2026): a purchase waits for its first payment; receipts are verified on Payment verification.
  async getReservations({ status } = {}) {
    const list = listOf(await data(api.get(`${CA}/reservations`, { params: status ? { status } : {} }))).map(toAdminReservation);
    return list.filter((r) => !status || r.status === status).sort((a, b) => new Date(b.submittedAt ?? 0) - new Date(a.submittedAt ?? 0));
  },
  getReservation: async (id) => toAdminReservation(await data(api.get(`${CA}/reservations/${id}`))),
  /** Plot numbers can be assigned any time: PATCH /company-admin/reservations/:id { plotNumbers: string[] }. */
  assignPlotNumbers: (id, { plotNumbers }) => data(api.patch(`${CA}/reservations/${id}`, { plotNumbers })),

  assignPartner: (id, { partnerId }) => data(api.patch(`${CA}/clients/${id}/assignment`, { partnerId: partnerId || null })),

  // ---- Buyer subscriptions (❌ not on the backend: its /subscriptions is the company's Landify plan) ----
  getSubscriptions: () => notOnServer("The list of buyer subscriptions"),
  getSubscriptionForm: () => notOnServer("The buyer subscription form"),
  saveSubscriptionForm: () => notOnServer("The buyer subscription form"),

  // ---- Sales partners ----
  getPartners: async ({ status } = {}) => listOf(await data(api.get(`${CA}/partners`))).map(toPartner).filter((p) => !status || p.status === status),
  approvePartner: (id) => data(api.post(`${CA}/partners/${id}/approve`)),
  /** { status: ACTIVE | SUSPENDED, reason } */
  setPartnerStatus: (id, { status, reason }) => data(api.patch(`${CA}/memberships/${id}`, { status, reason })),
  invitePartner: (body) => data(api.post(`${CA}/invites`, { email: body.email, fullName: body.fullName, role: "SALES_PARTNER" })),

  // ---- Payment verification ----
  async getPaymentSubmissions({ status } = {}) {
    const open = ["SUBMITTED", "UNDER_REVIEW"];
    return (await getSubmissions())
      .filter((s) => !status || (status === "OPEN" ? open.includes(s.status) : s.status === status))
      .sort((a, b) => new Date(a.submittedAt ?? 0) - new Date(b.submittedAt ?? 0));
  },
  async getPaymentSubmission(id) {
    const raw = await data(api.get(`${CA}/payment-submissions/${id}`));
    const s = toSubmission(raw);
    const plan = raw?.planId && typeof raw.planId === "object" ? raw.planId : null;
    return { ...s, duplicateOf: raw?.duplicateOf ?? null, plan: plan ? { ...plan, id: idOf(plan) } : null };
  },
  /** The page sends { amountReceived, receivedAt, notes }; the backend documents { note }. Both are sent. */
  verifySubmission: (id, { amountReceived, receivedAt, notes }) => data(api.post(`${CA}/payment-submissions/${id}/verify`, { note: notes, amountReceived, receivedAt })),
  querySubmission: (id, { question }) => data(api.post(`${CA}/payment-submissions/${id}/query`, { reason: question, note: question })),
  rejectSubmission: (id, { reason }) => data(api.post(`${CA}/payment-submissions/${id}/reject`, { reason })),
  reversePayment: (id, { reason }) => data(api.post(`${CA}/payments/${id}/reverse`, { reason })),

  // ---- KYC reviews ----
  getKycQueue: async ({ status } = {}) => listOf(await data(api.get(`${CA}/kyc/submissions`))).map(toKyc).filter((k) => !status || k.status === status),
  /** The page sends { decision: "approve" | "reject" | "query", notes } */
  reviewKyc: (id, { decision, notes }) => data(api.post(`${CA}/kyc/${id}/review`, { status: decision === "approve" ? "APPROVED" : decision === "query" ? "QUERIED" : "REJECTED", notes })),

  // ---- Default cases ----
  getDefaultCases: async () => listOf(await data(api.get(`${CA}/default-cases`))).map(toDefaultCase),
  resolveDefault: (id, { action, notes }) => data(api.post(`${CA}/default-cases/${id}/resolve`, { resolution: action, notes })),

  // ---- Feedback (the company's inbox: /company-admin/feedback; plain GET /feedback is the client's own list) ----
  getFeedback: async ({ channel } = {}) =>
    listOf(await data(api.get(`${CA}/feedback`))).map(toFeedback).filter((f) => !channel || f.channel === channel).sort((a, b) => new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0)),
  markFeedbackRead: (id) => data(api.patch(`${CA}/feedback/${id}`, { status: "READ" })),
  respondToFeedback: (id, response) => data(api.patch(`${CA}/feedback/${id}`, { status: "RESOLVED", response })),

  // ---- Company settings (❌ not on the backend yet) ----
  getSettings: () => notOnServer("Company settings (payment mode, review window, collection accounts)"),
  updateSettings: () => notOnServer("Saving company settings"),
  saveCollectionAccount: () => notOnServer("Collection accounts"),
  removeCollectionAccount: () => notOnServer("Collection accounts"),

  // ---- Data import: the CSV is read here and sent as rows (JSON) ----
  getImports: async () => listOf(await data(api.get(`${CA}/imports`))).map(toImport),
  async createImport({ kind, file }) {
    const rows = parseCsv(await file.text());
    if (!rows.length) throw Object.assign(new Error("The file has no rows under the header line."), { response: { status: 400, data: { message: "The file has no rows under the header line." } } });
    return toImport({ fileName: file.name, ...(await data(api.post(`${CA}/imports`, { entityType: upper(kind), sourceType: "CSV", rows }))) });
  },
};


/**
 * ✅ LIVE. A Company Admin who just signed up has no company yet, and every
 * company route answers 403 "Company context required" until they run this once.
 *   POST /companies/onboard { name, email, phone, cacNumber, tin, address, logo }
 * Afterwards we ask for a fresh access token, so the next requests carry the new companyId.
 */
export async function onboardCompany(body) {
  const res = await api.post("/companies/onboard", body);
  const company = res.data?.data?.company ?? res.data?.company ?? res.data?.data ?? {};
  const token = await refreshAccessToken().catch(() => null);
  return { companyId: company._id ?? company.id ?? userFromToken(token)?.companyId ?? null, company };
}
