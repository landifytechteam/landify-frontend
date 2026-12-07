// ---------------------------------------------------------------------------
// FAKE public marketplace (landify.com). Shows every listing that is Approved +
// Published (p.9): the demo company's (from the shared mock data, so a listing
// the Company Admin publishes appears here straight away) plus other companies'.
// Inquiries become leads in the Company Admin's Leads page.
// Used while the "public" module isn't in VITE_LIVE_MODULES (api/liveModules.js).
// ---------------------------------------------------------------------------
import * as db from "../mock/companyDb";
import { fail, now, wait } from "../mock/helpers";

const all = () => [
  ...db.properties
    .filter((p) => p.lifecycleState === "PUBLISHED" && p.isPublished)
    .map((p) => ({ ...p, companyId: db.company.id, companyName: db.company.name, titleDocument: p.tags?.includes("C of O") ? "C of O" : null })),
  ...db.marketplaceExtras,
];

/** Raw listing in the same field names as the live backend, so toProperty() maps both. */
const toRaw = (p) => ({
  _id: p.id, title: p.name, city: p.city, state: p.state, pricePerPlot: p.price, plotSize: p.size,
  availablePlots: p.plotsAvailable, totalPlots: p.plotsTotal, propertyType: p.propertyType,
  titleDocument: p.titleDocument, description: p.description, status: p.plotsAvailable > 0 ? "available" : "sold",
  images: [p.image], companyId: p.companyId, companyName: p.companyName, features: p.features, tags: p.tags,
  badge: p.tags?.includes("Limited units") ? "Limited Units" : undefined,
});

export const mockPublicApi = {
  /** Same filters as the live endpoint. `city` also matches state and name, like a search box. */
  async getProperties({ companyId, city, propertyType } = {}) {
    await wait(300);
    const q = city?.trim().toLowerCase();
    const companies = new Set(all().map((p) => p.companyId));
    // A real user's companyId won't match the demo ids, so the demo company stands in for "your company"
    const company = companyId && !companies.has(companyId) ? db.company.id : companyId;
    return all()
      .filter((p) => !company || p.companyId === company)
      .filter((p) => !q || `${p.name} ${p.city} ${p.state}`.toLowerCase().includes(q))
      .filter((p) => !propertyType || p.propertyType === propertyType)
      .map(toRaw);
  },
  async getProperty(id) {
    await wait(300);
    const p = all().find((x) => x.id === id) ?? fail("This property isn't available. It may have been sold or unpublished.", 404);
    return toRaw(p);
  },
  async submitInquiry({ propertyId, fullName, email, phone, message }) {
    await wait(500);
    const p = all().find((x) => x.id === propertyId);
    // Only the demo company's inquiries land in the admin's (mock) Leads page
    if (p?.companyId === db.company.id) {
      db.leads.unshift({ id: `ld${Date.now()}`, fullName, email, phone, status: "NEW", message, source: "Website inquiry", propertyName: p.name, createdAt: now() });
    }
    return { success: true };
  },
};
