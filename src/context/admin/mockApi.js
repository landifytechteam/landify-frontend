// ---------------------------------------------------------------------------
// FAKE backend for the Company Admin screens, grouped by architecture module
// (p.18). Same function names and shapes as the real ones in adminApi.js,
// so the backend dev can copy these response shapes.
// ---------------------------------------------------------------------------
import * as db from "../mock/companyDb";
import {
  applyPayment, byId, clientName, copy, fail, matches, now, paginate, partnerName,
  planView, propertyView, refreshInstalment, submissionView, wait,
} from "../mock/helpers";

const log = (property, action, notes = "", by = "You") => property.history.push({ at: now(), action, by, notes });
const DAY = 86400000;

export const overview = {
  async getOverview() {
    await wait();
    const subs = db.paymentSubmissions.map(submissionView);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const verifiedThisMonth = db.paymentSubmissions.filter((s) => s.status === "VERIFIED" && new Date(s.receivedAt).getTime() >= monthStart);
    const count = (state) => db.properties.filter((p) => p.lifecycleState === state).length;
    return copy({
      listings: { draft: count("DRAFT"), pending: count("PENDING_APPROVAL"), approved: count("APPROVED"), published: count("PUBLISHED"), rejected: count("REJECTED") },
      clients: { total: db.clients.length, active: db.clients.filter((c) => c.status === "ACTIVE").length },
      payments: {
        toVerify: subs.filter((s) => ["SUBMITTED", "UNDER_REVIEW"].includes(s.status)).length,
        overdueReviews: subs.filter((s) => s.overdue).length,
        collectedThisMonth: verifiedThisMonth.reduce((t, s) => t + s.amountReceived, 0),
        overdueInstalments: db.instalments.filter((i) => i.status === "OVERDUE").length,
      },
      kycToReview: db.kycSubmissions.filter((k) => k.status === "PENDING").length,
      partnersToApprove: db.partners.filter((p) => p.status === "APPLIED").length,
      openDefaults: db.defaultCases.filter((d) => d.stage !== "RESOLVED").length,
      unreadFeedback: db.feedback.filter((f) => !f.read).length,
      paymentMode: db.settings.paymentMode,
      recentSubscriptions: db.subscriptions.slice(-4).reverse().map((s) => ({
        id: s.id, clientName: clientName(s.clientId), propertyName: db.properties.find((p) => p.id === s.propertyId)?.name, leadPartner: partnerName(s.leadPartnerId), createdAt: s.createdAt,
      })),
    });
  },
  async getBadgeCounts() {
    await wait(150);
    return {
      payments: db.paymentSubmissions.filter((s) => ["SUBMITTED", "UNDER_REVIEW"].includes(s.status)).length,
      kyc: db.kycSubmissions.filter((k) => k.status === "PENDING").length,
      partners: db.partners.filter((p) => p.status === "APPLIED").length,
      defaults: db.defaultCases.filter((d) => d.stage === "UNRESOLVED" || d.stage === "OPTION_CHOSEN").length,
      feedback: db.feedback.filter((f) => !f.read).length,
      listings: db.properties.filter((p) => p.lifecycleState === "REJECTED").length,
    };
  },
};

export const projects = {
  async getProjects() {
    await wait();
    return copy(db.projects.map((pj) => {
      const props = db.properties.filter((p) => p.projectId === pj.id);
      // Plot count is derived, never typed in (p.8)
      return { ...pj, propertyCount: props.length, plotCount: props.reduce((t, p) => t + p.plotsTotal, 0), plotsAvailable: props.reduce((t, p) => t + p.plotsAvailable, 0) };
    }));
  },
  async createProject(body) {
    await wait(500);
    if (db.projects.some((p) => p.name.toLowerCase() === body.name.trim().toLowerCase())) fail("A project with this name already exists.", 409);
    const project = { id: `pj${Date.now()}`, ...body, name: body.name.trim() };
    db.projects.push(project);
    return copy(project);
  },
  async updateProject(id, body) {
    await wait(500);
    Object.assign(byId(db.projects, id, "Project"), body);
    return copy(byId(db.projects, id));
  },
  async deleteProject(id) {
    await wait(500);
    if (db.properties.some((p) => p.projectId === id)) fail("Can't delete: this project still has properties. Move or remove them first.", 409);
    db.projects.splice(db.projects.findIndex((p) => p.id === id), 1);
    return { success: true };
  },
};

export const properties = {
  async getProperties({ search, state, projectId } = {}) {
    await wait();
    return copy(db.properties
      .filter((p) => matches(search, p.name, p.city, p.state))
      .filter((p) => !state || p.lifecycleState === state)
      .filter((p) => !projectId || p.projectId === projectId)
      .map(propertyView));
  },
  async getProperty(id) {
    await wait();
    return copy(propertyView(byId(db.properties, id, "Property")));
  },
  async createProperty(body) {
    await wait(500);
    const property = {
      id: `pr${Date.now()}`, lifecycleState: "DRAFT", isPublished: false, hasDeposit: false, documents: [], history: [],
      image: "/images/properties/royal-gardens.jpg", features: [], tags: [], insights: "", ...body,
    };
    property.plotsAvailable = property.plotsTotal;
    log(property, "Created");
    db.properties.push(property);
    return copy(propertyView(property));
  },
  async updateProperty(id, body) {
    await wait(500);
    const p = byId(db.properties, id, "Property");
    if (p.lifecycleState === "PENDING_APPROVAL") fail("This listing is being reviewed. Withdraw it first to edit.", 409);
    Object.assign(p, body);
    // Open item C: do edits to a published listing need re-approval? Not decided, so only logged.
    log(p, "Edited", p.lifecycleState === "PUBLISHED" ? "Edited while published (open item C: re-approval undecided)." : "");
    return copy(propertyView(p));
  },
  async submitProperty(id) {
    await wait(500);
    const p = byId(db.properties, id, "Property");
    if (!["DRAFT", "REJECTED"].includes(p.lifecycleState)) fail("Only drafts or listings with requested changes can be submitted.", 409);
    if (!p.documents.some((d) => d.kind === "survey")) fail("Upload the registered survey first. Every listing needs one (PRD 6.3).");
    if (p.gpsLat == null || p.gpsLng == null) fail("Add the GPS coordinates first. Landify checks the location.");
    p.lifecycleState = "PENDING_APPROVAL";
    log(p, p.history.some((h) => h.action === "Submitted for approval") ? "Resubmitted for approval" : "Submitted for approval");
    return copy(propertyView(p));
  },
  async withdrawProperty(id) {
    await wait(400);
    const p = byId(db.properties, id, "Property");
    if (p.lifecycleState !== "PENDING_APPROVAL") fail("Only listings waiting for review can be withdrawn.", 409);
    p.lifecycleState = "DRAFT";
    log(p, "Withdrawn from review");
    return copy(propertyView(p));
  },
  async publishProperty(id) {
    await wait(400);
    const p = byId(db.properties, id, "Property");
    if (p.lifecycleState !== "APPROVED") fail("Only approved listings can be published.", 409);
    p.lifecycleState = "PUBLISHED";
    p.isPublished = true;
    log(p, "Published");
    return copy(propertyView(p));
  },
  async archiveProperty(id, { reason } = {}) {
    await wait(400);
    const p = byId(db.properties, id, "Property");
    if (!["APPROVED", "PUBLISHED"].includes(p.lifecycleState)) fail("Only approved or published listings can be archived.", 409);
    p.lifecycleState = "ARCHIVED";
    p.isPublished = false;
    log(p, "Archived", reason);
    return copy(propertyView(p));
  },
  async removeProperty(id) {
    await wait(400);
    const p = byId(db.properties, id, "Property");
    if (p.hasDeposit) fail("Can't remove: a client has paid a deposit on this listing (PRD 6.1). Archive it instead.", 409);
    db.properties.splice(db.properties.indexOf(p), 1);
    return { success: true };
  },
  /** Documents (p.16): the real flow asks for a signed upload URL first. */
  async addPropertyDocument(id, { kind, file }) {
    await wait(700);
    const p = byId(db.properties, id, "Property");
    const doc = { id: `d${Date.now()}`, kind, name: file.name, status: "UPLOADED" };
    p.documents.push(doc);
    log(p, `Uploaded ${kind}`, file.name);
    return copy(doc);
  },
  async removePropertyDocument(id, docId) {
    await wait(300);
    const p = byId(db.properties, id, "Property");
    p.documents = p.documents.filter((d) => d.id !== docId);
    return { success: true };
  },
  /** MOCK ONLY: stands in for the Super Admin's decision so you can test the loop. */
  async simulateReview(id, decision) {
    await wait(400);
    const p = byId(db.properties, id, "Property");
    if (p.lifecycleState !== "PENDING_APPROVAL") fail("Only pending listings can be reviewed.");
    p.lifecycleState = decision === "approve" ? "APPROVED" : "REJECTED";
    p.documents.forEach((d) => d.kind === "survey" && decision === "approve" && (d.status = "VERIFIED"));
    log(p, decision === "approve" ? "Approved" : "Changes requested", decision === "approve" ? "Survey verified. GPS check passed." : "Please upload a clearer survey plan.", "Landify review team");
    return copy(propertyView(p));
  },
};

export const clients = {
  async getClients(params = {}) {
    await wait();
    const { search, status, partnerId } = params;
    const list = db.clients
      .filter((c) => matches(search, c.fullName, c.email, c.phone))
      .filter((c) => !status || c.status === status)
      .filter((c) => !partnerId || (partnerId === "none" ? !c.assignedPartnerId : c.assignedPartnerId === partnerId))
      .map((c) => {
        const clientPlans = db.plans.filter((p) => p.clientId === c.id).map(planView);
        return { ...c, partnerName: partnerName(c.assignedPartnerId), plans: clientPlans.length, amountPaid: clientPlans.reduce((t, p) => t + p.amountPaid, 0), balance: clientPlans.reduce((t, p) => t + p.balance, 0) };
      });
    return copy({ ...paginate(list, params), partners: db.partners.filter((p) => p.status === "ACTIVE").map((p) => ({ value: p.id, label: p.fullName })) });
  },
  async assignPartner(clientId, { partnerId }) {
    await wait(500);
    const c = byId(db.clients, clientId, "Client");
    if (partnerId && db.partners.find((p) => p.id === partnerId)?.status !== "ACTIVE") fail("Only active partners can be assigned.");
    c.assignedPartnerId = partnerId || null;
    return copy(c);
  },
};

export const subscriptions = {
  async getSubscriptions() {
    await wait();
    return copy(db.subscriptions.map((s) => ({
      ...s, clientName: clientName(s.clientId), propertyName: db.properties.find((p) => p.id === s.propertyId)?.name,
      leadPartner: partnerName(s.leadPartnerId), source: s.leadPartnerId ? "Partner link" : "Direct",
    })).reverse());
  },
  async getSubscriptionForm() {
    await wait();
    return copy(db.subscriptionForm);
  },
  async saveSubscriptionForm({ fields }) {
    await wait(500);
    db.subscriptionForm.fields = fields;
    return copy(db.subscriptionForm);
  },
};

export const partners = {
  async getPartners({ status } = {}) {
    await wait();
    return copy(db.partners.filter((p) => !status || p.status === status));
  },
  async approvePartner(id) {
    await wait(500);
    const p = byId(db.partners, id, "Partner");
    if (p.status !== "APPLIED") fail("Only applications can be approved.");
    p.status = "ACTIVE";
    return copy(p);
  },
  async setPartnerStatus(id, { status, reason }) {
    await wait(500);
    const p = byId(db.partners, id, "Partner");
    p.status = status;
    p.statusReason = reason;
    return copy(p);
  },
  async invitePartner({ email, fullName }) {
    await wait(600);
    if (db.partners.some((p) => p.email.toLowerCase() === email.toLowerCase())) fail("This person is already a partner or applicant.", 409);
    return { success: true, email, fullName, expiresAt: new Date(Date.now() + 7 * DAY).toISOString() };
  },
};

export const payments = {
  async getPaymentSubmissions({ status } = {}) {
    await wait();
    const open = ["SUBMITTED", "UNDER_REVIEW"];
    return copy(db.paymentSubmissions
      .filter((s) => !status || (status === "OPEN" ? open.includes(s.status) : s.status === status))
      .map(submissionView)
      // Admin queue: oldest first (p.12)
      .sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt)));
  },
  async getPaymentSubmission(id) {
    await wait();
    const s = byId(db.paymentSubmissions, id, "Submission");
    // Opening it moves Submitted → Under review (p.12)
    if (s.status === "SUBMITTED") s.status = "UNDER_REVIEW";
    const duplicateOf = db.paymentSubmissions.find((o) => o.id !== s.id && o.transferRef === s.transferRef);
    return copy({ ...submissionView(s), duplicateOf: duplicateOf?.id ?? null, plan: planView(db.plans.find((p) => p.id === s.planId)) });
  },
  async verifySubmission(id, { amountReceived, receivedAt, notes }) {
    await wait(600);
    const s = byId(db.paymentSubmissions, id, "Submission");
    if (!["SUBMITTED", "UNDER_REVIEW"].includes(s.status)) fail("This submission was already decided.", 409);
    Object.assign(s, { status: "VERIFIED", amountReceived: Number(amountReceived), receivedAt, notes });
    applyPayment(s.instalmentId, Number(amountReceived));
    return copy(submissionView(s));
  },
  async querySubmission(id, { question }) {
    await wait(500);
    const s = byId(db.paymentSubmissions, id, "Submission");
    Object.assign(s, { status: "NEEDS_INFO", question });
    refreshInstalment(byId(db.instalments, s.instalmentId));
    return copy(submissionView(s));
  },
  async rejectSubmission(id, { reason }) {
    await wait(500);
    const s = byId(db.paymentSubmissions, id, "Submission");
    Object.assign(s, { status: "REJECTED", reason });
    refreshInstalment(byId(db.instalments, s.instalmentId));
    return copy(submissionView(s));
  },
  async reversePayment(id, { reason }) {
    await wait(500);
    const s = byId(db.paymentSubmissions, id, "Submission");
    if (s.status !== "VERIFIED") fail("Only verified payments can be reversed.");
    Object.assign(s, { status: "REVERSED", reason });
    applyPayment(s.instalmentId, -s.amountReceived);
    return copy(submissionView(s));
  },
};

export const kyc = {
  async getKycQueue({ status } = {}) {
    await wait();
    return copy(db.kycSubmissions.filter((k) => !status || k.status === status).map((k) => {
      const c = db.clients.find((x) => x.id === k.clientId);
      return { ...k, clientName: c?.fullName, clientEmail: c?.email, flags: c?.kycFlags ?? 0 };
    }));
  },
  async reviewKyc(id, { decision, notes }) {
    await wait(500);
    const k = byId(db.kycSubmissions, id, "KYC submission");
    const c = byId(db.clients, k.clientId, "Client");
    if (decision === "approve") {
      k.status = "VERIFIED";
      c.kycStatus = "VERIFIED";
    } else {
      c.kycFlags += 1;
      // Repeated flags restrict the account (open item 6: how many)
      const restricted = c.kycFlags >= db.settings.kycMaxFlags;
      k.status = restricted ? "RESTRICTED" : "FAILED";
      c.kycStatus = k.status;
      if (restricted) c.status = "RESTRICTED";
    }
    k.notes = notes;
    return copy(k);
  },
};

export const defaults = {
  async getDefaultCases() {
    await wait();
    return copy(db.defaultCases.map((d) => ({ ...d, clientName: clientName(d.clientId), plan: planView(db.plans.find((p) => p.id === d.planId)) })));
  },
  async resolveDefault(id, { action, notes }) {
    await wait(500);
    const d = byId(db.defaultCases, id, "Default case");
    d.stage = "RESOLVED";
    d.notes = notes;
    d.resolution = action;
    return copy(d);
  },
};

export const feedback = {
  async getFeedback({ channel } = {}) {
    await wait();
    return copy(db.feedback.filter((f) => !channel || f.channel === channel).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  },
  async markFeedbackRead(id) {
    await wait(150);
    byId(db.feedback, id).read = true;
    return { success: true };
  },
};

export const settings = {
  async getSettings() {
    await wait();
    return copy({ ...db.settings, collectionAccounts: db.collectionAccounts });
  },
  async updateSettings(changes) {
    await wait(500);
    if (changes.refundDeductionPct != null && (changes.refundDeductionPct < 30 || changes.refundDeductionPct > 40)) fail("The refund deduction must be between 30% and 40% (PRD 4.4).");
    Object.assign(db.settings, changes);
    return copy(db.settings);
  },
  async saveCollectionAccount(body) {
    await wait(500);
    if (!/^\d{10}$/.test(body.accountNumber)) fail("Account numbers are 10 digits.");
    if (body.id) Object.assign(byId(db.collectionAccounts, body.id, "Account"), body);
    else db.collectionAccounts.push({ ...body, id: `ca${Date.now()}`, isActive: true });
    return copy(db.collectionAccounts);
  },
  async removeCollectionAccount(id) {
    await wait(400);
    if (db.collectionAccounts.filter((a) => a.isActive && a.id !== id).length === 0 && db.settings.paymentMode === "MANUAL") {
      fail("Manual mode needs at least one active collection account.");
    }
    db.collectionAccounts.splice(db.collectionAccounts.findIndex((a) => a.id === id), 1);
    return copy(db.collectionAccounts);
  },
};

const REQUIRED_COLUMNS = { clients: ["fullName", "email", "phone"], payments: ["email", "propertyName", "amountPaid", "datePaid"] };

export const imports = {
  async getImports() {
    await wait();
    return copy([...db.imports].reverse());
  },
  /** Reads the CSV in the browser and checks each row, like the real import would. */
  async createImport({ kind, file }) {
    const text = await file.text();
    await wait(800);
    const [headerLine, ...lines] = text.split(/\r?\n/).filter((l) => l.trim());
    if (!headerLine) fail("The file is empty.");
    const headers = headerLine.split(",").map((h) => h.trim());
    const missing = REQUIRED_COLUMNS[kind].filter((c) => !headers.includes(c));
    if (missing.length) fail(`Missing column(s): ${missing.join(", ")}. Download the template for the right headings.`);
    const errors = [];
    lines.forEach((line, i) => {
      const row = Object.fromEntries(line.split(",").map((v, j) => [headers[j], v.trim()]));
      if (row.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) errors.push({ row: i + 2, message: `"${row.email}" is not a valid email.` });
      if (row.phone !== undefined && !/^(\+?234|0)[789]\d{9}$/.test(row.phone.replace(/[\s-]/g, ""))) errors.push({ row: i + 2, message: `"${row.phone}" is not a valid Nigerian phone number.` });
      if (row.amountPaid !== undefined && Number.isNaN(Number(row.amountPaid))) errors.push({ row: i + 2, message: `"${row.amountPaid}" is not a number.` });
    });
    const job = {
      id: `im${Date.now()}`, fileName: file.name, kind, rows: lines.length, imported: lines.length - new Set(errors.map((e) => e.row)).size,
      status: errors.length ? "COMPLETED_WITH_ERRORS" : "COMPLETED", errors, createdAt: now(),
    };
    db.imports.push(job);
    return copy(job);
  },
};

export const leads = {
  async getLeads() {
    await wait();
    return copy(db.leads);
  },
  async createLead(body) {
    await wait(500);
    const lead = { id: `ld${Date.now()}`, status: "NEW", source: "Added manually", propertyName: "", message: "", createdAt: now(), ...body };
    db.leads.unshift(lead);
    return copy(lead);
  },
  async updateLead(id, changes) {
    await wait(300);
    Object.assign(byId(db.leads, id, "Lead"), changes);
    return { success: true };
  },
};
