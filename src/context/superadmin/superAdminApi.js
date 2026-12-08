import api from "../../api/axios";
import { checklistItems, rejectionCategories } from "../../data/moderation";
import { data, idOf, listOf, matches, nameOf, notOnServer, num, paginate, placeOf, upper } from "../../api/shape";

// ---------------------------------------------------------------------------
// EVERY super admin request lives here. Pages import `superAdminApi` and never
// call axios directly, so this file is the one place to wire up the backend.
// ✅ LIVE (28 Nov 2026), no mock data:
//   users      GET /super-admin/users · PATCH /super-admin/users/:id/status · DELETE /auth/admin/users/:id
//   companies  GET /super-admin/companies[?status&search] · GET /super-admin/companies/:id
//              PATCH /super-admin/companies/:id/status · /approve · /reject   POST /companies
//   moderation GET /super-admin/moderation[/:id] · POST /super-admin/moderation/:id/approve · /reject
// Only the hyphenated /super-admin/ copies are deployed: /superadmin/* and
// /admin/users answer "Route not found" (checked logged in, 28 Nov 2026).
// The overview and sidebar count are built from those lists.
// ❌ Not on the backend yet: all properties, audit log, system settings,
//    editing a company, inviting admins by email.
// ---------------------------------------------------------------------------

// Review checklist and rejection reasons are product rules, kept in the frontend
const CHECKLIST = checklistItems;
const REJECTION_CATEGORIES = rejectionCategories;

// Backend company status UNDER_REVIEW | APPROVED | REJECTED → the pages' values
const COMPANY_STATUS = { UNDER_REVIEW: "under_review", PENDING: "under_review", APPROVED: "active", ACTIVE: "active", REJECTED: "rejected", SUSPENDED: "suspended" };
const toCompany = (raw = {}) => {
  const place = placeOf(raw.location ?? raw.address);
  return {
    id: idOf(raw),
    name: raw.name ?? "",
    legalName: raw.legalName ?? raw.name ?? "",
    rcNumber: raw.cacNumber ?? raw.rcNumber ?? "",
    tin: raw.tin ?? "",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    address: typeof raw.address === "string" ? raw.address : place.address,
    city: raw.city ?? place.city,
    state: raw.state ?? place.state,
    status: COMPANY_STATUS[upper(raw.status)] ?? String(raw.status ?? "").toLowerCase(),
    verified: upper(raw.status) === "APPROVED",
    subscriptionPlan: raw.subscriptionPlan ?? null,
    joinedAt: raw.createdAt ?? null,
    lastReviewed: raw.reviewedAt ? { by: nameOf(raw.reviewedBy, "Landify"), at: raw.reviewedAt } : null,
    statusReason: raw.statusReason ?? raw.reason ?? "",
  };
};

/** Anything the server sends → plain text the page can show ("" when there's nothing). Objects never reach JSX. */
const text = (v, fallback = "") => {
  if (v == null || v === "") return fallback;
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && !Array.isArray(v)) {
    const named = v.name ?? v.label ?? v.title ?? v.fullName ?? v.type;
    if (typeof named === "string") return named;
    if (v.value != null) return [v.value, v.unit].filter((x) => x != null && x !== "").join(" ");
  }
  return fallback;
};
const DECISION_STATES = { APPROVED: "approved", PUBLISHED: "approved", REJECTED: "rejected", ARCHIVED: "archived" };

// A moderation item (a property waiting for review) → the pages' shape
const toSubmission = (raw = {}) => {
  const company = raw.companyId && typeof raw.companyId === "object" ? raw.companyId : null;
  const place = placeOf(raw.location);
  const images = (Array.isArray(raw.images) ? raw.images : []).map((i) => (typeof i === "string" ? i : i?.url)).filter((u) => typeof u === "string" && u);
  const plotSize = text(raw.plotSize);
  const state = upper(raw.moderationStatus ?? raw.approvalStatus ?? raw.lifecycleState ?? raw.status);
  const moderation = { PENDING: "pending", PENDING_APPROVAL: "pending", SUBMITTED: "pending", APPROVED: "approved", PUBLISHED: "approved", REJECTED: "rejected", ARCHIVED: "archived" }[state] ?? "pending";
  return {
    id: idOf(raw),
    name: text(raw.title ?? raw.name, "Untitled property"),
    companyId: idOf(raw.companyId),
    companyName: text(nameOf(company, raw.companyName ?? "")),
    companyStatus: COMPANY_STATUS[upper(company?.status)] ?? "active",
    location: place.text,
    moderation,
    publication: state === "PUBLISHED" ? "published" : "unpublished",
    submissionType: raw.submissionType === "resubmission" || raw.resubmitted ? "resubmission" : "initial",
    submittedAt: raw.submittedAt ?? raw.updatedAt ?? raw.createdAt ?? null,
    submittedBy: text(nameOf(raw.submittedBy ?? raw.createdBy, ""), "the company"),
    updatedAt: raw.updatedAt ?? null,
    details: {
      type: text(raw.propertyType, "–"),
      plotSize: plotSize ? (/^\d+(\.\d+)?$/.test(plotSize) ? `${plotSize} m²` : plotSize) : "–",
      plots: num(raw.totalPlots ?? raw.availablePlots),
      area: text(raw.area, "–"),
      price: num(raw.price) ?? 0,
      title: text(raw.titleDocument ?? raw.titleType, "–"),
      address: text(place.address || place.text, "–"),
      description: text(raw.description),
    },
    images,
    documents: (Array.isArray(raw.documents) ? raw.documents : []).filter(Boolean).map((d, i) => {
      const url = typeof d === "string" ? d : typeof d.url === "string" ? d.url : typeof d.fileUrl === "string" ? d.fileUrl : null;
      return {
        id: idOf(d) ?? String(i),
        name: text(typeof d === "string" ? "" : d.name ?? d.title ?? d.type, `Document ${i + 1}`),
        // file doubles as the table row key, so it must be unique
        file: url ?? `${text(d.name, "document")}-${i + 1}`,
        url,
        size: text(d.size, "size not given"),
        type: text(d.type),
        reviewed: Boolean(d.reviewed),
      };
    }),
    checklist: raw.checklist && typeof raw.checklist === "object" ? raw.checklist : moderation === "pending" ? {} : null,
    decision: decisionOf(raw, state),
    decisionReason: text(raw.rejectionReason ?? raw.moderationNotes ?? raw.reviewNotes),
  };
};

/** { by, at } for the "Decision recorded" panel, from whichever fields the server uses. */
function decisionOf(raw, state) {
  if (raw.decision && typeof raw.decision === "object") return { by: text(nameOf(raw.decision.by, raw.decision.by), "Landify"), at: raw.decision.at ?? raw.reviewedAt ?? null };
  if (!DECISION_STATES[state]) return null;
  const at = raw.reviewedAt ?? raw.moderatedAt ?? raw.approvedAt ?? raw.rejectedAt ?? null;
  return at ? { by: text(nameOf(raw.reviewedBy ?? raw.moderatedBy, ""), "Landify"), at } : null;
}

const STALE_MS = 2 * 86400000;
const isStale = (p) => p.submittedAt && Date.now() - new Date(p.submittedAt).getTime() > STALE_MS;

const listCompanies = async (params = {}) => listOf(await data(api.get("/super-admin/companies", { params }))).map(toCompany);
const listModeration = async () => listOf(await data(api.get("/super-admin/moderation"))).map(toSubmission);

const realPlatform = {
  /** Built from the live lists: there's no overview route. */
  async getOverview() {
    const [companies, queue, admins] = await Promise.all([
      listCompanies().catch(() => []),
      listModeration().catch(() => []),
      listUsers({ accountType: "Company Admin" }).catch(() => []),
    ]);
    const pending = queue.filter((p) => p.moderation === "pending");
    return {
      companies: {
        total: companies.length,
        active: companies.filter((c) => c.status === "active").length,
        underReview: companies.filter((c) => c.status === "under_review").length,
        suspended: companies.filter((c) => c.status === "suspended" || c.status === "rejected").length,
      },
      admins: { total: admins.length, active: admins.filter((a) => a.access === "active").length, invited: 0, restricted: admins.filter((a) => a.access !== "active").length },
      // No "all properties" route yet: only the moderation queue is known
      properties: { total: null, published: null, approvedUnpublished: null, pending: pending.length, rejected: null, archived: null },
      moderation: { pending: pending.length, olderThan48h: pending.filter(isStale).length },
      recentActivity: [],
      pendingSubmissions: [...pending].sort((a, b) => new Date(b.submittedAt ?? 0) - new Date(a.submittedAt ?? 0)).slice(0, 3),
    };
  },
  getBadgeCounts: async () => ({ moderation: (await listModeration()).filter((p) => p.moderation === "pending").length }),

  // ---- Companies ----
  async getCompanies({ search, status, state, page, pageSize } = {}) {
    const [all, admins, queue] = await Promise.all([listCompanies(search ? { search } : {}), listUsers({ accountType: "Company Admin" }).catch(() => []), listModeration().catch(() => [])]);
    // Per-company counts from the live users and moderation lists. There's no
    // "all properties" route, so published/approved counts stay unknown (0).
    const statsFor = (id) => {
      const own = admins.filter((x) => String(x.companyId) === String(id));
      const pending = queue.filter((p) => String(p.companyId) === String(id) && p.moderation === "pending").length;
      return { admins: own.length, activeAdmins: own.filter((x) => x.access === "active").length, invitedAdmins: 0, properties: pending, pending, published: 0, approvedUnpublished: 0, rejected: 0, archived: 0 };
    };
    const list = all.filter((c) => matches(search, c.name, c.id, c.email)).filter((c) => !status || c.status === status || (status === "suspended" && c.status === "rejected")).filter((c) => !state || c.state === state);
    const underReview = all.filter((c) => c.status === "under_review");
    const suspended = all.filter((c) => c.status === "suspended" || c.status === "rejected");
    return {
      ...paginate(list.map((c) => ({ ...c, stats: statsFor(c.id) })), { page, pageSize }),
      summary: {
        total: all.length, totalProperties: null, active: all.filter((c) => c.status === "active").length,
        underReview: underReview.length, underReviewNames: underReview.map((c) => c.name), suspended: suspended.length, suspendedNames: suspended.map((c) => c.name),
      },
      states: [...new Set(all.map((c) => c.state).filter(Boolean))].sort(),
      updatedAt: new Date().toISOString(),
    };
  },
  async getCompany(id) {
    const raw = await data(api.get(`/super-admin/companies/${id}`));
    const companyRaw = raw?.company ?? raw;
    const admins = listOf(raw?.admins ?? raw?.companyAdmins ?? []).map(toAdmin);
    return {
      company: toCompany(companyRaw),
      stats: { admins: admins.length, activeAdmins: admins.filter((a) => a.access === "active").length, invitedAdmins: 0, properties: 0, pending: 0, published: 0, approvedUnpublished: 0, rejected: 0, archived: 0 },
      admins,
      submissions: listOf(raw?.properties ?? raw?.submissions ?? []).map(toSubmission),
      audit: [],
    };
  },
  /** POST /companies { name, email, phone, cacNumber, tin, address, subscriptionPlan } */
  createCompany: async (body) =>
    toCompany(await data(api.post("/companies", { name: body.name, email: body.email, phone: body.phone, cacNumber: body.rcNumber ?? body.cacNumber, tin: body.tin, address: [body.address, body.city, body.state].filter(Boolean).join(", ") }))),
  updateCompany: () => notOnServer("Editing a company's details"),
  /**
   * The pages send { status: active | under_review | suspended, reason }.
   * The backend has approve / reject / back-to-review, but no "suspend": suspending maps to reject.
   */
  setCompanyStatus(id, { status, reason }) {
    if (status === "active") return data(api.patch(`/super-admin/companies/${id}/approve`, { reason }));
    if (status === "under_review") return data(api.patch(`/super-admin/companies/${id}/status`, { status: "UNDER_REVIEW", reason }));
    return data(api.patch(`/super-admin/companies/${id}/reject`, { reason }));
  },

  // ---- Moderation ----
  async getModerationQueue({ tab = "pending", search, companyId, type, flag, sort = "newest", page, pageSize } = {}) {
    const all = await listModeration();
    const flags = { stale: isStale, resubmission: (p) => p.submissionType === "resubmission", hold: (p) => p.companyStatus !== "active" };
    const list = all
      .filter((p) => p.moderation === tab)
      .filter((p) => matches(search, p.name, p.id))
      .filter((p) => !companyId || p.companyId === companyId)
      .filter((p) => !type || p.submissionType === type)
      .filter((p) => !flag || flags[flag](p))
      .sort((a, b) => (sort === "oldest" ? 1 : -1) * (new Date(a.submittedAt ?? 0) - new Date(b.submittedAt ?? 0)))
      .map((p) => ({ ...p, hold: flags.hold(p) }));
    const pending = all.filter((p) => p.moderation === "pending");
    const word = (p) => p.name.split(" ")[0];
    return {
      ...paginate(list, { page, pageSize }),
      summary: {
        pending: pending.length, pendingCompanies: new Set(pending.map((p) => p.companyId)).size,
        stale: pending.filter(isStale).length, staleNames: pending.filter(isStale).map(word),
        resubmissions: pending.filter(flags.resubmission).length, hold: pending.filter(flags.hold).length,
        holdNames: pending.filter(flags.hold).flatMap((p) => [p.name, p.companyName]),
      },
      tabCounts: { pending: pending.length, approved: all.filter((p) => p.moderation === "approved").length, rejected: all.filter((p) => p.moderation === "rejected").length, archived: all.filter((p) => p.moderation === "archived").length },
      companies: [...new Map(all.map((p) => [p.companyId, { value: p.companyId, label: p.companyName || "Company" }])).values()],
    };
  },
  async getSubmission(id) {
    const [raw, queue] = await Promise.all([data(api.get(`/super-admin/moderation/${id}`)), listModeration().catch(() => [])]);
    // The detail route may wrap the property ({ property, documents }) or return it directly
    const item = toSubmission(raw?.property ? { ...raw.property, documents: raw.property.documents ?? raw.documents } : raw ?? {});
    const pending = queue.filter((p) => p.moderation === "pending").sort((a, b) => new Date(b.submittedAt ?? 0) - new Date(a.submittedAt ?? 0));
    const position = pending.findIndex((p) => p.id === id);
    return {
      ...item,
      company: { id: item.companyId, name: item.companyName, status: item.companyStatus, stats: { admins: 0, activeAdmins: 0, invitedAdmins: 0, properties: 0, pending: 0, published: 0, approvedUnpublished: 0, rejected: 0, archived: 0 } },
      queue: { position: position + 1, total: pending.length, prevId: position > 0 ? pending[position - 1].id : null, nextId: position >= 0 && position < pending.length - 1 ? pending[position + 1].id : null },
      approvalBlocked: null,
      checklistItems: CHECKLIST ?? [],
      rejectionCategories: REJECTION_CATEGORIES ?? [],
    };
  },
  /** The page sends { checklist }: the ticked checks go along as notes. */
  approveSubmission: (id, { checklist, notes } = {}) =>
    data(api.post(`/super-admin/moderation/${id}/approve`, { notes: notes ?? `Checks passed: ${Object.keys(checklist ?? {}).filter((k) => checklist[k]).join(", ")}`, checklist })),
  rejectSubmission: (id, { category, reason }) => data(api.post(`/super-admin/moderation/${id}/reject`, { reason: `${category}: ${reason}`, notes: reason, category })),

  // ---- ❌ Not on the backend yet ----
  getProperties: () => notOnServer("The list of all properties on the platform"),
  getAuditEvents: () => notOnServer("The audit log"),
  getSettings: () => notOnServer("System settings"),
  updateSettings: () => notOnServer("Saving system settings"),
};

// ---- Admins (live) ----------------------------------------------------------
// GET /admin/users returns a flat list of user accounts. The Admin access page
// expects pages + summary counts + a company filter, so build those here.

const notYet = (what) => () => {
  const error = new Error(`${what} isn't on the server yet. For now, the company admin signs up at /signup as a "Company Admin" and onboards their company.`);
  error.response = { status: 501, data: { message: error.message } };
  return Promise.reject(error);
};

const toAdmin = (u = {}) => {
  const company = typeof u.companyId === "object" && u.companyId ? u.companyId : null;
  const companyId = company?._id ?? u.companyId ?? null;
  return {
    id: u._id ?? u.id,
    name: u.fullName ?? u.name ?? u.email,
    email: u.email ?? "",
    phone: u.phone ?? "",
    companyId,
    // Names only come back if the backend populates companyId. TODO: ask for that.
    companyName: company?.name ?? u.companyName ?? (companyId ? `Company …${String(companyId).slice(-6)}` : "No company yet"),
    // The backend only has isActive (true/false), so "invited"/"revoked" don't exist live
    access: u.isActive === false ? "suspended" : "active",
    isVerified: u.isVerified !== false,
    lastActive: u.lastLogin ?? u.lastActive ?? u.updatedAt ?? null,
    createdAt: u.createdAt ?? null,
  };
};

const listUsers = async (params) => {
  const body = await data(api.get("/super-admin/users", { params }));
  return (Array.isArray(body) ? body : body?.data ?? []).map(toAdmin);
};

const realAdmins = {
  async getAdmins({ search, companyId, access, group, page = 1, pageSize = 10 } = {}) {
    const all = await listUsers({ accountType: "Company Admin", ...(search ? { search } : {}) });
    const groups = { active: (a) => a.access === "active", invited: () => false, restricted: (a) => a.access === "suspended" };
    const items = all
      .filter((a) => !companyId || String(a.companyId) === String(companyId))
      .filter((a) => !access || a.access === access)
      .filter((a) => !group || groups[group](a));
    const companies = [...new Map(all.filter((a) => a.companyId).map((a) => [String(a.companyId), { value: String(a.companyId), label: a.companyName }])).values()];
    const platform = await listUsers({ accountType: "Super Admin" }).catch(() => []);
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total: items.length,
      page,
      pageSize,
      summary: {
        platform: platform.length,
        active: all.filter(groups.active).length,
        invited: 0,
        invitedCompanies: [],
        restricted: all.filter(groups.restricted).length,
        suspended: all.filter(groups.restricted).length,
        revoked: 0,
      },
      companies,
    };
  },
  getPlatformAdmins: async () => (await listUsers({ accountType: "Super Admin" })).map((a) => ({ ...a, mfa: false })),
  // body from the page: { access: "active" | "suspended" | "revoked", reason }
  async setAdminAccess(id, { access, reason }) {
    if (access === "revoked") return notYet("Revoking access (permanently)")();
    const body = await data(api.patch(`/super-admin/users/${id}/status`, { isActive: access === "active", reason }));
    return toAdmin(body?.data ?? body);
  },
  deleteUser: (id) => data(api.delete(`/auth/admin/users/${id}`)),
  inviteAdmin: notYet("Inviting administrators by email"),
  resendInvite: notYet("Resending invitations"),
};

// Your own super admin account. These act on real accounts, so they are ALWAYS live.
const accountApi = {
  // body: { currentPassword, newEmail?, newPassword? }   (401 = wrong current password)
  // PATCH, not PUT: the Swagger page says PUT, but the server only answers PATCH
  updateCredentials: (body) => data(api.patch("/auth/super-admin/credentials", body)),
  // Permanently delete your own super admin account. 400 if you're the last one.
  resignAccount: (password) => data(api.delete("/auth/super-admin/self", { data: { password } })),
};

export const superAdminApi = { ...realPlatform, ...realAdmins, ...accountApi };
