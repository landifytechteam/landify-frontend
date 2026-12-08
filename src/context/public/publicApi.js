import api from "../../api/axios";
import { toPaymentOptions } from "../../data/paymentOptions";
import { isLive } from "../../api/liveModules";
import { isPublicListing } from "../../api/listingStage";
import { mockPublicApi } from "./mockPublicApi";
import { fromApiPropertyType, toApiPropertyType } from "../../data/landing";

// ---------------------------------------------------------------------------
// Public storefront: no login needed. ✅ All three are LIVE (checked 19 Nov 2026),
// but the live list is still empty, so mock listings show unless
// VITE_LIVE_MODULES includes "public".
//   GET  /public/properties?companyId&city&propertyType   (propertyType = LAND | HOUSE | COMMERCIAL)
//   GET  /public/properties/:id
//   POST /public/inquiries  { companyId, propertyId, fullName, email, phone, message }
//        companyId, fullName, email and phone are required. The inquiry becomes
//        a lead in that company's GET /leads.
//
// The Swagger docs don't show the property fields yet, so `toProperty` below
// accepts the common names (_id or id, title or name, ...) and turns every
// property into ONE shape for the pages. If something shows up blank, log
// the raw response and add the backend's field name here. Nowhere else.
// ---------------------------------------------------------------------------

// Shown when a listing has no photo. Deliberately not a real estate photo, so it
// never looks like the company uploaded it.
export const NO_PHOTO = "/images/no-photo.svg";

// Responses may be [..], { data: [..] }, { properties: [..] } or { data: { properties: [..] } }
function pickList(body) {
  if (Array.isArray(body)) return body;
  const inner = body?.data ?? body?.properties ?? body?.items ?? body?.results;
  if (Array.isArray(inner)) return inner;
  if (inner && typeof inner === "object") return pickList(inner);
  return [];
}
function pickOne(body) {
  const inner = body?.data ?? body?.property ?? body;
  return inner?.property ?? inner;
}

const text = (v) => (typeof v === "string" ? v : v?.name ?? "");
const imageUrl = (img) => (typeof img === "string" ? img : img?.url ?? img?.secure_url ?? img?.src);

/** One property, in the shape every public page uses. */
export function toProperty(raw = {}) {
  const loc = typeof raw.location === "object" && raw.location ? raw.location : {};
  const city = raw.city ?? loc.city ?? "";
  const state = raw.state ?? loc.state ?? "";
  const images = (raw.images ?? raw.photos ?? raw.media ?? (raw.image ? [raw.image] : [])).map(imageUrl).filter(Boolean);
  const company = typeof raw.company === "object" && raw.company ? raw.company : typeof raw.companyId === "object" && raw.companyId ? raw.companyId : {};

  return {
    id: raw._id ?? raw.id,
    name: raw.title ?? raw.name ?? "Untitled property",
    city,
    state,
    location: [city, state].filter(Boolean).join(", ") || (typeof raw.location === "string" ? raw.location : "") || raw.address || "Nigeria",
    address: raw.address ?? loc.address ?? "",
    price: Number(raw.pricePerPlot ?? raw.price ?? raw.amount ?? 0),
    propertyType: fromApiPropertyType(raw.propertyType ?? raw.type) ?? "Land",
    plotSize: raw.plotSize ?? raw.size ?? raw.sizeSqm ?? null,
    plotsAvailable: raw.availablePlots ?? raw.plotsAvailable ?? raw.numberOfPlots ?? raw.totalPlots ?? null,
    totalPlots: raw.totalPlots ?? raw.plotsTotal ?? null,
    // Outright / instalment terms / deposit per plot, set by the company (null until the backend stores them)
    paymentOptions: toPaymentOptions(raw),
    title: raw.titleDocument ?? raw.documentType ?? raw.landTitle ?? null,
    description: raw.description ?? "",
    features: (raw.features ?? raw.amenities ?? []).map(text).filter(Boolean),
    status: raw.status ?? raw.availability ?? "available",
    createdAt: raw.createdAt ?? null,
    images: images.length ? images : [NO_PHOTO],
    hasPhoto: images.length > 0,
    companyId: company._id ?? company.id ?? (typeof raw.companyId === "string" ? raw.companyId : raw.company?.toString?.()) ?? null,
    companyName: text(raw.company) || company.name || raw.companyName || "",
    raw, // the original object, for debugging
  };
}

// Mock marketplace until "public" is in VITE_LIVE_MODULES (the live list is empty for now)
const LIVE = isLive("public");

// MongoDB ids are 24 hex characters. The backend answers 500 (not 404) for any
// other id, e.g. an old mock link like /properties/pr2, so stop those here.
const isObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id));
const notFound = () => {
  const error = new Error("This property isn't available. It may have been sold or unpublished.");
  error.response = { status: 404, data: { message: error.message } };
  throw error;
};

export const publicApi = {
  /** filters: { companyId?, city?, propertyType? }. Empty values are left out. */
  async getProperties(filters = {}) {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    if (!LIVE) return (await mockPublicApi.getProperties(params)).map(toProperty);
    if (params.propertyType) params.propertyType = toApiPropertyType(params.propertyType);
    const res = await api.get("/public/properties", { params });
    // The server decides what buyers see (it must return published listings only);
    // the frontend just leaves out anything marked archived.
    return pickList(res.data).filter(isPublicListing).map(toProperty);
  },

  async getProperty(id) {
    if (!LIVE) return toProperty(await mockPublicApi.getProperty(id));
    if (!isObjectId(id)) notFound();
    const res = await api.get(`/public/properties/${id}`);
    const raw = pickOne(res.data);
    if (!isPublicListing(raw)) notFound(); // archived
    return toProperty(raw);
  },

  /** body: { companyId, propertyId, fullName, email, phone, message } */
  async submitInquiry(body) {
    if (!LIVE) return mockPublicApi.submitInquiry(body);
    const res = await api.post("/public/inquiries", body);
    return res.data;
  },
};
