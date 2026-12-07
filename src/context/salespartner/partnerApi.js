import api from "../../api/axios";
import { publicApi, toProperty } from "../public/publicApi";
import { isPublicListing } from "../../api/listingStage";
import { COMMISSION_STATES } from "../../data/statuses";
import { data, idOf, listOf, matches, nameOf, num, paginate, placeOf, upper } from "../../api/shape";

// ---------------------------------------------------------------------------
// EVERY sales partner request lives here, no mock data. The live routes use
// the plural prefix /partners/ (the earlier /partner/* paths were 404).
// Checked live 1 Dec 2026: dashboard, clients, commissions, properties and
// companies all answer 200. If a route ever 404s, the dashboard shows zeros
// plus a notice naming it, and Properties falls back to the public listings.
//   GET  /partners/dashboard          { summary: { totalClients, availableProperties, totalCommissions,
//                                      totalEarned, pendingCommissionAmount, paidCommissionAmount }, recentClients[] }
//   GET  /partners/clients?search&status     (a partner's clients are Leads)
//   POST /partners/clients            { fullName, email, phone, status, companyId, propertyId, budget, notes }
//   GET  /partners/commissions?status        status PENDING | APPROVED | PAID | CANCELLED
//   GET  /partners/commissions/:id
//   GET  /partners/properties?companyId&search
//   GET  /partners/companies · POST /partners/companies/:companyId/apply
//   POST /partners/invites/:inviteId/accept · PATCH /partners/payout-bank
// The backend doesn't page or summarise these lists, so this file does it.
// /partners/companies returns each company plus membershipStatus, membershipId
// and pendingInviteId. /partners/properties isn't documented, so its mapper
// accepts common names.
// Profile, notifications and password: context/account/accountApi.js.
// ---------------------------------------------------------------------------

// Status values shared by the pages, the filters and the mappers below
export const CLIENT_STATUSES = [
  { value: "active", label: "Active", tone: "green" },
  { value: "pending", label: "Pending", tone: "gold" },
];
export const PURCHASE_STATUSES = [
  { value: "inquiry", label: "Inquiry", tone: "grey" },
  { value: "in_progress", label: "Payment in progress", tone: "gold" },
  { value: "completed", label: "Completed", tone: "blue" },
];
export const COMMISSION_STATUSES = COMMISSION_STATES;

/** { value, label, tone } for a status value, from one of the lists above. */
export const statusInfo = (list, value) => list.find((s) => s.value === value) ?? { value, label: value, tone: "grey" };

// ---- Mappers -------------------------------------------------------------------

// Lead status → the partner pages' two columns
const PURCHASE_OF = { CLOSED_WON: "completed", NEGOTIATION: "in_progress", INSPECTION_SCHEDULED: "in_progress" };
const toClient = (raw = {}) => {
  const lead = upper(raw.status);
  const property = raw.propertyId && typeof raw.propertyId === "object" ? raw.propertyId : null;
  return {
    id: idOf(raw),
    fullName: raw.fullName ?? "",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    propertyId: idOf(raw.propertyId),
    propertyName: nameOf(property, raw.propertyTitle ?? raw.propertyName ?? ""),
    propertyLocation: property ? placeOf(property.location).text : raw.propertyLocation ?? "",
    status: lead === "NEW" || lead === "CLOSED_LOST" ? "pending" : "active",
    purchaseStatus: PURCHASE_OF[lead] ?? "inquiry",
    leadStatus: lead,
    budget: num(raw.budget),
    notes: raw.notes ?? "",
    lastActivityAt: raw.updatedAt ?? raw.createdAt ?? null,
    createdAt: raw.createdAt ?? null,
  };
};

// PENDING → pending, APPROVED → earned (awaiting payout), PAID → paid, CANCELLED → cancelled
const COMMISSION_OF = { PENDING: "pending", APPROVED: "earned", PAID: "paid", CANCELLED: "cancelled" };
const toCommission = (raw = {}) => {
  const id = idOf(raw);
  const date = raw.createdAt ?? raw.date ?? null;
  return {
    id,
    reference: raw.reference ?? `COM-${String(id ?? "").slice(-6).toUpperCase()}`,
    date,
    clientName: raw.clientName ?? nameOf(raw.leadId, ""),
    propertyName: raw.propertyTitle ?? nameOf(raw.propertyId, ""),
    propertyLocation: raw.propertyLocation ?? "",
    amountPaid: num(raw.dealValue) ?? 0,
    rate: num(raw.commissionRate) != null ? Number(raw.commissionRate) / 100 : null,
    amount: num(raw.amount) ?? 0,
    status: COMMISSION_OF[upper(raw.status)] ?? String(raw.status ?? "").toLowerCase(),
    paymentMethod: raw.paymentMethod ?? "Bank Transfer",
    paidAt: raw.paidAt ?? null,
    notes: raw.notes ?? "",
  };
};

// A company the partner can sell for, with their link to it.
// The status says where the partner stands: NONE → can apply · APPLIED → waiting for
// the Company Admin · INVITED → can accept · ACTIVE → selling for them · REJECTED/SUSPENDED.
const AFFILIATION_OF = {
  NONE: "NONE", NOT_APPLIED: "NONE", AVAILABLE: "NONE",
  APPLIED: "APPLIED", PENDING: "APPLIED", PENDING_APPROVAL: "APPLIED", REQUESTED: "APPLIED",
  INVITED: "INVITED", INVITE_PENDING: "INVITED", PENDING_INVITE: "INVITED",
  ACTIVE: "ACTIVE", APPROVED: "ACTIVE", MEMBER: "ACTIVE", JOINED: "ACTIVE",
  REJECTED: "REJECTED", DECLINED: "REJECTED", SUSPENDED: "SUSPENDED", REVOKED: "SUSPENDED",
};
const toPartnerCompany = (raw = {}) => {
  const company = raw.company && typeof raw.company === "object" ? raw.company : raw.companyId && typeof raw.companyId === "object" ? raw.companyId : raw;
  const membership = raw.membership ?? raw.affiliation ?? raw.partnership ?? {};
  const invite = raw.invite ?? raw.pendingInvite ?? membership.invite ?? null;
  const inviteId = raw.pendingInviteId ?? idOf(invite) ?? raw.inviteId ?? membership.inviteId ?? null;
  // GET /partners/companies: { ...company, membershipStatus: "NONE"…, membershipId, pendingInviteId }.
  // raw.status is the company's own Landify status, not the partner's, so it's never used here.
  const named = upper(raw.membershipStatus ?? raw.affiliationStatus ?? raw.partnerStatus ?? membership.status);
  const status = inviteId && (!named || named === "NONE") ? "INVITED" : named;
  return {
    id: idOf(company) ?? idOf(raw.companyId) ?? idOf(raw),
    name: nameOf(company, raw.companyName ?? "Company"),
    location: (typeof company.address === "string" ? company.address : "") || placeOf(company.location ?? company.address).text,
    email: company.email ?? "",
    affiliation: AFFILIATION_OF[status] ?? "NONE",
    inviteId,
    commissionRate: num(raw.commissionRate ?? membership.commissionRate),
    joinedAt: membership.approvedAt ?? raw.joinedAt ?? null,
  };
};

/** Is this axios error the backend's "this route isn't deployed" 404? */
export const isMissingRoute = (err) => err?.response?.status === 404 && /route not found/i.test(String(err?.response?.data?.message ?? ""));

// ---- Date helpers for the summaries ---------------------------------------------
const startOfMonth = (offset = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime(); };
const inRange = (date, from, to = Infinity) => { const t = new Date(date).getTime(); return t >= from && t < to; };
const sum = (list, key) => list.reduce((t, x) => t + (Number(x[key]) || 0), 0);
const pct = (now, before) => (before ? Math.round(((now - before) / before) * 100) : 0);
const PERIOD_START = { month: () => [startOfMonth(0), Infinity], last_month: () => [startOfMonth(-1), startOfMonth(0)], year: () => [new Date(new Date().getFullYear(), 0, 1).getTime(), Infinity] };

const allClients = async () => listOf(await data(api.get("/partners/clients"))).map(toClient);
const allCommissions = async () => listOf(await data(api.get("/partners/commissions"))).map(toCommission);

export const partnerApi = {
  /** Dashboard: the backend's totals, plus month figures worked out from the lists. */
  async getDashboard({ period = "month" } = {}) {
    // A route that isn't deployed yet counts as "no data" (and is named in
    // `missingRoutes` so the page can say so); any other failure is a real error.
    const missingRoutes = [];
    const settle = (request, path, empty) =>
      request.catch((err) => {
        if (!isMissingRoute(err)) throw err;
        missingRoutes.push(path);
        return empty;
      });
    const [dash, clients, commissions] = await Promise.all([
      settle(data(api.get("/partners/dashboard")), "GET /partners/dashboard", {}),
      settle(allClients(), "GET /partners/clients", []),
      settle(allCommissions(), "GET /partners/commissions", []),
    ]);
    const s = dash?.summary ?? {};
    const [from, to] = (PERIOD_START[period] ?? PERIOD_START.month)();
    const inPeriod = commissions.filter((c) => inRange(c.date, from, to));
    const prev = commissions.filter((c) => inRange(c.date, startOfMonth(-1), startOfMonth(0)));
    const thisMonth = commissions.filter((c) => inRange(c.date, startOfMonth(0)));
    const pendingClients = clients.filter((c) => c.purchaseStatus === "in_progress");
    return {
      stats: {
        totalClients: num(s.totalClients) ?? clients.length,
        clientsThisMonth: clients.filter((c) => inRange(c.createdAt, startOfMonth(0))).length,
        totalSales: num(s.totalCommissions) ?? commissions.length,
        salesThisMonth: thisMonth.length,
        commissionTotal: num(s.totalEarned) ?? sum(commissions, "amount"),
        commissionChangePct: pct(sum(thisMonth, "amount"), sum(prev, "amount")),
      },
      performance: {
        salesValue: sum(inPeriod, "amountPaid"),
        salesChangePct: pct(sum(inPeriod, "amountPaid"), sum(prev, "amountPaid")),
        commissions: sum(inPeriod, "amount"),
        commissionsChangePct: pct(sum(inPeriod, "amount"), sum(prev, "amount")),
        pendingPayments: num(s.pendingCommissionAmount) ?? 0,
        pendingClients: pendingClients.length,
        conversionRate: clients.length ? Math.round((clients.filter((c) => c.purchaseStatus === "completed").length / clients.length) * 100) : 0,
        conversionChangePct: 0,
        salesCount: inPeriod.length,
        // No monthly target on the backend yet: null hides the target message
        monthlyTarget: null,
      },
      availableProperties: num(s.availableProperties),
      topProperty: null,
      missingRoutes,
    };
  },

  async getClients(params = {}) {
    const all = await allClients();
    const list = all
      .filter((c) => matches(params.search, c.fullName, c.email, c.phone))
      .filter((c) => !params.status || c.status === params.status)
      .filter((c) => !params.propertyId || c.propertyId === params.propertyId)
      .filter((c) => !params.purchaseStatus || c.purchaseStatus === params.purchaseStatus)
      .sort((a, b) => new Date(b.lastActivityAt ?? 0) - new Date(a.lastActivityAt ?? 0));
    const monthStart = startOfMonth(0);
    const commissions = await allCommissions().catch(() => []);
    const properties = [...new Map(all.filter((c) => c.propertyId).map((c) => [c.propertyId, { value: c.propertyId, label: c.propertyName || "Property" }])).values()];
    return {
      ...paginate(list, params),
      summary: {
        total: all.length,
        newThisMonth: all.filter((c) => inRange(c.createdAt, monthStart)).length,
        active: all.filter((c) => c.status === "active").length,
        activeThisMonth: all.filter((c) => c.status === "active" && inRange(c.createdAt, monthStart)).length,
        pending: all.filter((c) => c.status === "pending").length,
        sales: commissions.length,
        salesThisMonth: commissions.filter((c) => inRange(c.date, monthStart)).length,
      },
      properties,
    };
  },

  /** body from AddClientModal: { fullName, email, phone, propertyId?, notes?, companyId? } */
  createClient: async (body) => toClient(await data(api.post("/partners/clients", { status: "NEW", ...body }))),

  async getCommissions({ status, range, months = 6, page, pageSize } = {}) {
    const all = await allCommissions();
    const DAY = 86400000;
    const from = { "30d": Date.now() - 30 * DAY, "90d": Date.now() - 90 * DAY, year: new Date(new Date().getFullYear(), 0, 1).getTime() }[range] ?? 0;
    const list = all.filter((c) => !status || c.status === status).filter((c) => inRange(c.date, from)).sort((a, b) => new Date(b.date) - new Date(a.date));
    const thisMonth = all.filter((c) => inRange(c.date, startOfMonth(0)));
    const unpaid = all.filter((c) => c.status === "pending" || c.status === "earned");
    const monthly = Array.from({ length: Number(months) }, (_, i) => {
      const start = startOfMonth(i - Number(months) + 1);
      const inMonth = all.filter((c) => inRange(c.date, start, startOfMonth(i - Number(months) + 2)));
      const d = new Date(start);
      return { month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, paid: sum(inMonth.filter((c) => c.status === "paid"), "amount"), pending: sum(inMonth.filter((c) => c.status !== "paid" && c.status !== "cancelled"), "amount") };
    });
    return {
      ...paginate(list, { page, pageSize }),
      summary: {
        total: sum(all.filter((c) => c.status !== "cancelled"), "amount"),
        totalSales: all.length,
        paid: sum(all.filter((c) => c.status === "paid"), "amount"),
        paidCount: all.filter((c) => c.status === "paid").length,
        pending: sum(unpaid, "amount"),
        earned: sum(all.filter((c) => c.status === "earned"), "amount"),
        thisMonth: sum(thisMonth, "amount"),
        thisMonthSales: thisMonth.length,
      },
      monthly,
    };
  },

  getCommission: async (id) => toCommission(await data(api.get(`/partners/commissions/${id}`))),

  /**
   * Properties the partner can sell. `companyId` narrows it to one company.
   * Until GET /partners/properties is deployed, the live public listings are used
   * (published ones only, the same rule buyers get).
   */
  async getProperties({ companyId, search } = {}) {
    const params = { ...(companyId ? { companyId } : {}), ...(search ? { search } : {}) };
    try {
      return listOf(await data(api.get("/partners/properties", { params }))).filter(isPublicListing).map(toProperty);
    } catch (err) {
      if (!isMissingRoute(err)) throw err;
      const list = await publicApi.getProperties(companyId ? { companyId } : {});
      return list.filter((p) => matches(search, p.name, p.location));
    }
  },
  /** One property: the public detail route has the full record. */
  getProperty: (id) => publicApi.getProperty(id),

  // ---- Companies the partner sells for (/salespartner/companies) ----
  getCompanies: async () => listOf(await data(api.get("/partners/companies")), "companies").map(toPartnerCompany),
  applyToCompany: (companyId) => data(api.post(`/partners/companies/${companyId}/apply`)),
  acceptInvite: (inviteId) => data(api.post(`/partners/invites/${inviteId}/accept`)),

  // ---- Where commissions are paid (Settings → Payout bank account) ----
  /** The saved account, from GET /me (the backend has no GET route for it; null when none is saved). */
  async getPayoutBank() {
    const me = await data(api.get("/me"));
    const bank = me?.payoutBank ?? me?.payoutAccount ?? me?.bankAccount ?? me?.partnerProfile?.payoutBank ?? null;
    return bank?.accountNumber ? { bankName: bank.bankName ?? "", accountNumber: bank.accountNumber, accountName: bank.accountName ?? "", bankCode: bank.bankCode ?? "" } : null;
  },
  /** { bankName, accountNumber, accountName, bankCode? } */
  updatePayoutBank: (body) => data(api.patch("/partners/payout-bank", body)),
};
