import api from "../../api/axios";
import { isLive } from "../../api/liveModules";
import { mockLeads } from "../admin/adminApi";

// ---------------------------------------------------------------------------
// Company leads (logged-in Company Admin; the backend scopes them to the
// admin's company and answers 403 "Company context required" otherwise).
// ✅ All LIVE (checked 19 Nov 2026):
//   GET    /leads
//   POST   /leads        { fullName, email, phone, status }
//   GET    /leads/:id
//   PATCH  /leads/:id    { ...changed fields }   (PUT answers 404)
//   DELETE /leads/:id
//
// Public inquiries (POST /public/inquiries) show up here as leads too.
// The response fields aren't documented yet, so `toLead` accepts common names.
// ---------------------------------------------------------------------------

// TODO: confirm the full status list with the backend dev. Only "NEW" is documented.
export const LEAD_STATUSES = [
  { value: "NEW", label: "New" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "QUALIFIED", label: "Qualified" },
  { value: "CONVERTED", label: "Converted" },
  { value: "LOST", label: "Lost" },
];

function pickList(body) {
  if (Array.isArray(body)) return body;
  const inner = body?.data ?? body?.leads ?? body?.items;
  if (Array.isArray(inner)) return inner;
  if (inner && typeof inner === "object") return pickList(inner);
  return [];
}
const pickOne = (body) => body?.data?.lead ?? body?.lead ?? body?.data ?? body;

export function toLead(raw = {}) {
  const property = typeof raw.property === "object" && raw.property ? raw.property : typeof raw.propertyId === "object" && raw.propertyId ? raw.propertyId : null;
  return {
    id: raw._id ?? raw.id,
    fullName: raw.fullName ?? raw.name ?? "Unnamed lead",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    status: String(raw.status ?? "NEW").toUpperCase(),
    message: raw.message ?? raw.notes ?? "",
    source: raw.source ?? (raw.propertyId || raw.property ? "Website inquiry" : "Added manually"),
    propertyName: property?.title ?? property?.name ?? "",
    createdAt: raw.createdAt ?? raw.created_at ?? null,
  };
}

const realLeads = {
  async getLeads() {
    const res = await api.get("/leads");
    return pickList(res.data).map(toLead);
  },
  async createLead(body) {
    const res = await api.post("/leads", body);
    return toLead(pickOne(res.data));
  },
  /** changes: e.g. { status: "CONTACTED" }. The page updates its own copy of the lead. */
  async updateLead(id, changes) {
    const res = await api.patch(`/leads/${id}`, changes);
    return res.data;
  },
};
// Mock leads answer until "leads" is in VITE_LIVE_MODULES. Switch it on together
// with "public" so storefront inquiries and the Leads page use the same data.
export const leadsApi = isLive("leads") ? realLeads : mockLeads;
