// ---------------------------------------------------------------------------
// ONE in-memory company ("GoRealty and Homes") shared by the Company Admin and
// Client mocks, so workflows connect while you test: a receipt the client
// uploads shows up in the admin's queue; verifying it updates the client's
// balance. Shapes follow the Architecture Overview data model (p.8).
// Resets when the page reloads.
// TODO (backend): money is in naira here; the architecture proposes storing kobo.
// Agree whether the API sends naira or kobo.
// ---------------------------------------------------------------------------

const DAY = 86400000;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString();
const img = (name) => `/images/properties/${name}.jpg`;

export const company = { id: "co1", name: "GoRealty and Homes" };
export const CURRENT_CLIENT_ID = "cl1"; // the logged-in client in mock mode

export const settings = {
  paymentMode: "MANUAL", // GATEWAY | MANUAL
  receiptReviewDays: 2,
  kycRequirements: { idNumber: true, idDocument: true, selfie: true, dateOfBirth: true, address: true },
  kycMaxFlags: 3,
  gracePeriodDays: 30,
  finalNoticeDays: 14,
  refundDeductionPct: 35,
  docTurnaroundDays: 14,
  partnerChecks: { bankNameMatch: true, idVerified: true },
  commissionRatePct: 10,
};

export const collectionAccounts = [
  { id: "ca1", bankName: "GTBank", accountName: "GoRealty and Homes Ltd", accountNumber: "0123456789", isActive: true },
  { id: "ca2", bankName: "Zenith Bank", accountName: "GoRealty and Homes Ltd", accountNumber: "1012345678", isActive: false },
];

export const projects = [
  { id: "pj1", name: "Lekki Gardens Phase 2", location: "Lekki, Lagos", corridor: "Lekki–Epe corridor", launchDate: iso(-400), basePrice: 2500000, appreciationRate: 15 },
  { id: "pj2", name: "Epe Palm Estate", location: "Epe, Lagos", corridor: "Lekki–Epe corridor", launchDate: iso(-200), basePrice: 1800000, appreciationRate: 20 },
  { id: "pj3", name: "Ekiti Hills", location: "Ado-Ekiti, Ekiti", corridor: "Ado-Ekiti ring road", launchDate: iso(-90), basePrice: 3200000, appreciationRate: 12 },
];

const history = (...entries) => entries.map(([days, action, by, notes = ""]) => ({ at: iso(days), action, by, notes }));

export const properties = [
  {
    id: "pr1", projectId: "pj1", name: "Eden Cresent", city: "Lekki", state: "Lagos", size: 500, price: 2500000,
    plotsTotal: 40, plotsAvailable: 24, propertyType: "Land", lifecycleState: "PUBLISHED", isPublished: true,
    gpsLat: 6.4474, gpsLng: 3.4739, image: img("eden-cresent"),
    description: "Serviced residential plots minutes from the Lekki Free Trade Zone.",
    features: ["Gated estate", "Perimeter fence", "Good road network"], insights: "Land values on this corridor rose ~18% last year.",
    tags: ["Serviced plots", "C of O"], hasDeposit: true,
    documents: [{ id: "d1", kind: "survey", name: "Registered survey.pdf", status: "VERIFIED" }, { id: "d2", kind: "brochure", name: "Eden brochure.pdf", status: "UPLOADED" }],
    history: history([-60, "Created", "You"], [-58, "Submitted for approval", "You"], [-55, "Approved", "Landify review team", "Survey verified. GPS check passed."], [-54, "Published", "You"]),
  },
  {
    id: "pr2", projectId: "pj2", name: "Palm City", city: "Epe", state: "Lagos", size: 400, price: 1800000,
    plotsTotal: 30, plotsAvailable: 12, propertyType: "Land", lifecycleState: "PUBLISHED", isPublished: true,
    gpsLat: 6.5841, gpsLng: 3.9832, image: img("palm-city"), description: "Affordable plots close to the new Epe expressway.",
    features: ["Dry land", "Instant allocation"], insights: "", tags: ["Flex Plan"], hasDeposit: true,
    documents: [{ id: "d3", kind: "survey", name: "Survey plan.pdf", status: "VERIFIED" }],
    history: history([-40, "Created", "You"], [-39, "Submitted for approval", "You"], [-36, "Approved", "Landify review team"], [-36, "Published", "You"]),
  },
  {
    id: "pr3", projectId: "pj3", name: "Hilltop View", city: "Ado-Ekiti", state: "Ekiti", size: 600, price: 3200000,
    plotsTotal: 25, plotsAvailable: 25, propertyType: "Land", lifecycleState: "PENDING_APPROVAL", isPublished: false,
    gpsLat: 7.6233, gpsLng: 5.2209, image: img("hilltop-view"), description: "Hillside plots with views over Ado-Ekiti.",
    features: ["Hill view"], insights: "", tags: [], hasDeposit: false,
    documents: [{ id: "d4", kind: "survey", name: "Survey.pdf", status: "UPLOADED" }],
    history: history([-5, "Created", "You"], [-3, "Submitted for approval", "You"]),
  },
  {
    id: "pr4", projectId: "pj1", name: "The Dominion", city: "Lekki", state: "Lagos", size: 800, price: 4500000,
    plotsTotal: 12, plotsAvailable: 3, propertyType: "Commercial", lifecycleState: "APPROVED", isPublished: false,
    gpsLat: 6.4521, gpsLng: 3.5012, image: img("the-dominion"), description: "Large mixed-use plots on the main road.",
    features: ["Road-facing"], insights: "", tags: ["Limited units"], hasDeposit: false,
    documents: [{ id: "d5", kind: "survey", name: "Survey.pdf", status: "VERIFIED" }, { id: "d6", kind: "C of O", name: "C of O.pdf", status: "VERIFIED" }],
    history: history([-20, "Created", "You"], [-18, "Submitted for approval", "You"], [-12, "Approved", "Landify review team", "Ready to publish."]),
  },
  {
    id: "pr5", projectId: "pj2", name: "Royal Gardens", city: "Epe", state: "Lagos", size: 450, price: 1950000,
    plotsTotal: 20, plotsAvailable: 20, propertyType: "Land", lifecycleState: "REJECTED", isPublished: false,
    gpsLat: 6.59, gpsLng: 3.97, image: img("royal-gardens"), description: "Quiet residential plots.",
    features: [], insights: "", tags: [], hasDeposit: false,
    documents: [],
    history: history([-15, "Created", "You"], [-14, "Submitted for approval", "You"], [-10, "Changes requested", "Landify review team", "No registered survey uploaded. GPS pin is 2km from the stated address."]),
  },
  {
    id: "pr6", projectId: "pj3", name: "King's Court", city: "Ado-Ekiti", state: "Ekiti", size: 500, price: 2800000,
    plotsTotal: 18, plotsAvailable: 18, propertyType: "Land", lifecycleState: "DRAFT", isPublished: false,
    gpsLat: null, gpsLng: null, image: img("kings-court"), description: "",
    features: [], insights: "", tags: [], hasDeposit: false, documents: [],
    history: history([-1, "Created", "You"]),
  },
];

export const partners = [
  { id: "pt1", fullName: "Emmanuel Okafor", email: "emmanuel.okafor@example.com", phone: "+234 801 234 5678", status: "ACTIVE", joinedAt: iso(-200), clients: 6, sales: 4, commissionEarned: 420000, payoutBank: "GTBank", accountName: "Emmanuel Okafor", accountNumber: "0234567891", idType: "NIN", checks: { bankNameMatch: true, idVerified: true } },
  { id: "pt2", fullName: "Kemi Balogun", email: "kemi.balogun@example.com", phone: "+234 802 118 2290", status: "ACTIVE", joinedAt: iso(-120), clients: 3, sales: 1, commissionEarned: 180000, payoutBank: "Access Bank", accountName: "Kemi Balogun", accountNumber: "0987654321", idType: "BVN", checks: { bankNameMatch: true, idVerified: true } },
  { id: "pt3", fullName: "Tola Adeyemi", email: "tola.adeyemi@example.com", phone: "+234 803 456 7890", status: "APPLIED", joinedAt: iso(-2), clients: 0, sales: 0, commissionEarned: 0, payoutBank: "Kuda", accountName: "Tola Adeyemi", accountNumber: "2003456789", idType: "NIN", checks: { bankNameMatch: true, idVerified: false } },
  { id: "pt4", fullName: "Musa Ibrahim", email: "musa.ibrahim@example.com", phone: "+234 807 664 1123", status: "APPLIED", joinedAt: iso(-1), clients: 0, sales: 0, commissionEarned: 0, payoutBank: "UBA", accountName: "Ibrahim Musa Sani", accountNumber: "1029384756", idType: "BVN", checks: { bankNameMatch: false, idVerified: true } },
  { id: "pt5", fullName: "Grace Okon", email: "grace.okon@example.com", phone: "+234 813 450 7781", status: "SUSPENDED", joinedAt: iso(-300), clients: 2, sales: 0, commissionEarned: 0, payoutBank: "Zenith Bank", accountName: "Grace Okon", accountNumber: "1122334455", idType: "NIN", checks: { bankNameMatch: true, idVerified: true } },
];

export const clients = [
  { id: "cl1", fullName: "Chinedu Okafor", email: "chinedu.okafor@example.com", phone: "+234 801 555 0101", status: "ACTIVE", assignedPartnerId: "pt1", kycStatus: "VERIFIED", kycFlags: 0, createdAt: iso(-90) },
  { id: "cl2", fullName: "Blessing Adeyemi", email: "blessing.adeyemi@example.com", phone: "+234 803 555 0102", status: "ACTIVE", assignedPartnerId: "pt1", kycStatus: "VERIFIED", kycFlags: 0, createdAt: iso(-70) },
  { id: "cl3", fullName: "Fatima Yusuf", email: "fatima.yusuf@example.com", phone: "+234 809 555 0103", status: "ACTIVE", assignedPartnerId: "pt2", kycStatus: "VERIFIED", kycFlags: 0, createdAt: iso(-150) },
  { id: "cl4", fullName: "Daniel Martins", email: "daniel.martins@example.com", phone: "+234 810 555 0104", status: "PROSPECT", assignedPartnerId: null, kycStatus: "PENDING", kycFlags: 0, createdAt: iso(-3) },
  { id: "cl5", fullName: "Ngozi Eze", email: "ngozi.eze@example.com", phone: "+234 803 555 0105", status: "PROSPECT", assignedPartnerId: "pt2", kycStatus: "FAILED", kycFlags: 1, createdAt: iso(-8) },
  { id: "cl6", fullName: "Samuel Obi", email: "samuel.obi@example.com", phone: "+234 816 555 0106", status: "RESTRICTED", assignedPartnerId: null, kycStatus: "RESTRICTED", kycFlags: 3, createdAt: iso(-30) },
];

export const subscriptionForm = {
  fields: [
    { id: "f1", label: "Next of kin full name", type: "text", required: true, options: [] },
    { id: "f2", label: "Next of kin phone", type: "text", required: true, options: [] },
    { id: "f3", label: "Occupation", type: "text", required: false, options: [] },
    { id: "f4", label: "How did you hear about us?", type: "select", required: false, options: ["Sales partner", "Instagram", "Friend or family", "Other"] },
  ],
};

export const subscriptions = [
  { id: "sb1", clientId: "cl1", propertyId: "pr1", leadPartnerId: "pt1", createdAt: iso(-85), answers: { f1: "Ada Okafor", f2: "+234 802 000 1111", f3: "Engineer", f4: "Sales partner" } },
  { id: "sb2", clientId: "cl2", propertyId: "pr2", leadPartnerId: "pt1", createdAt: iso(-65), answers: { f1: "Tunde Adeyemi", f2: "+234 803 000 2222", f3: "Doctor", f4: "Sales partner" } },
  { id: "sb3", clientId: "cl1", propertyId: "pr2", leadPartnerId: null, createdAt: iso(-145), answers: { f1: "Aisha Yusuf", f2: "+234 809 000 3333", f3: "Trader", f4: "Instagram" } },
];

// Flex plans: deposit + monthly instalments
export const plans = [];
export const instalments = [];
function addPlan({ id, clientId, propertyId, subscriptionId, leadPartnerId, startDays, termMonths, deposit, paidCount, status = "ACTIVE" }) {
  const property = properties.find((p) => p.id === propertyId);
  const ref = `LND-${String(plans.length + 41).padStart(4, "0")}`;
  plans.push({ id, clientId, propertyId, subscriptionId, leadPartnerId, type: "FLEX", totalPrice: property.price, deposit, termMonths, frequency: "monthly", status, startDate: iso(startDays), reference: ref });
  const monthly = Math.round((property.price - deposit) / termMonths);
  for (let n = 0; n <= termMonths; n++) {
    const due = startDays + n * 30;
    const paid = n < paidCount;
    instalments.push({
      id: `${id}-i${n}`, planId: id, number: n, reference: `${ref}-${String(n).padStart(2, "0")}`,
      label: n === 0 ? "Deposit" : `Instalment ${n}`,
      dueDate: iso(due), amountDue: n === 0 ? deposit : monthly, amountPaid: paid ? (n === 0 ? deposit : monthly) : 0,
      status: paid ? "PAID" : due < 0 ? "OVERDUE" : due < 7 ? "DUE" : "UPCOMING",
    });
  }
}
addPlan({ id: "pl1", clientId: "cl1", propertyId: "pr1", subscriptionId: "sb1", leadPartnerId: "pt1", startDays: -84, termMonths: 6, deposit: 700000, paidCount: 3 });
addPlan({ id: "pl2", clientId: "cl2", propertyId: "pr2", subscriptionId: "sb2", leadPartnerId: "pt1", startDays: -64, termMonths: 6, deposit: 500000, paidCount: 2 });
// The demo client (cl1) also has a plan in default, to test the "missed payment" screens
addPlan({ id: "pl3", clientId: "cl1", propertyId: "pr2", subscriptionId: "sb3", leadPartnerId: null, startDays: -144, termMonths: 6, deposit: 500000, paidCount: 2, status: "DEFAULT" });

export const paymentSubmissions = [
  { id: "ps1", instalmentId: "pl2-i2", planId: "pl2", clientId: "cl2", amountClaimed: 216667, datePaid: iso(-3), payerName: "Blessing Adeyemi", paidByOther: false, otherName: "", relationship: "", bank: "Access Bank", transferRef: "000013251106123456789", receiptName: "receipt-oct.pdf", receiptUrl: null, status: "SUBMITTED", submittedAt: iso(-3), amountReceived: null, receivedAt: null, notes: "", question: "", reason: "", duplicate: false },
  { id: "ps2", instalmentId: "pl1-i3", planId: "pl1", clientId: "cl1", amountClaimed: 300000, datePaid: iso(-1), payerName: "Ada Okafor", paidByOther: true, otherName: "Ada Okafor", relationship: "Wife", bank: "GTBank", transferRef: "000058251110987654321", receiptName: "transfer.jpg", receiptUrl: null, status: "UNDER_REVIEW", submittedAt: iso(-1), amountReceived: null, receivedAt: null, notes: "", question: "", reason: "", duplicate: false },
  { id: "ps3", instalmentId: "pl2-i1", planId: "pl2", clientId: "cl2", amountClaimed: 216667, datePaid: iso(-30), payerName: "Blessing Adeyemi", paidByOther: false, otherName: "", relationship: "", bank: "Access Bank", transferRef: "000013251006111111111", receiptName: "sept.pdf", receiptUrl: null, status: "VERIFIED", submittedAt: iso(-30), amountReceived: 216667, receivedAt: iso(-30), notes: "Matched statement line 14.", question: "", reason: "", duplicate: false },
];

export const kycSubmissions = [
  { id: "ky1", clientId: "cl4", idType: "NIN", idNumber: "12345678901", idDocumentName: "nin-slip.jpg", selfieName: "selfie.jpg", dateOfBirth: "1990-04-12", address: "12 Admiralty Way, Lekki, Lagos", status: "PENDING", submittedAt: iso(-1), notes: "", autoCheck: "Name match 92%. Photo match passed." },
  { id: "ky2", clientId: "cl5", idType: "BVN", idNumber: "22233344455", idDocumentName: "passport.pdf", selfieName: "selfie2.jpg", dateOfBirth: "1988-11-02", address: "4 Allen Avenue, Ikeja, Lagos", status: "FAILED", submittedAt: iso(-6), notes: "Selfie too blurry.", autoCheck: "Photo match failed." },
];

export const defaultCases = [
  { id: "dc1", planId: "pl3", clientId: "cl1", stage: "FINAL_NOTICE", finalNoticeAt: iso(-4), windowEndsAt: iso(10), option: null, deductionPct: settings.refundDeductionPct, notes: "" },
];

export const documents = [
  { id: "doc1", planId: "pl1", clientId: "cl1", kind: "contract", name: "Contract of Sale", status: "READY" },
  { id: "doc2", planId: "pl1", clientId: "cl1", kind: "invoice", name: "Invoice + acknowledgement letter", status: "READY" },
  { id: "doc3", planId: "pl1", clientId: "cl1", kind: "survey", name: "Survey plan (your plot)", status: "NOT_AVAILABLE" },
  { id: "doc4", planId: "pl1", clientId: "cl1", kind: "C of O", name: "Certificate of Occupancy", status: "NOT_AVAILABLE" },
];

export const feedback = [
  { id: "fb1", channel: "PRIVATE", authorName: "Blessing Adeyemi", targetName: "GoRealty and Homes", rating: null, body: "Please add a WhatsApp number for payment questions.", createdAt: iso(-2), read: false },
  { id: "fb2", channel: "PARTNER", authorName: "Chinedu Okafor", targetName: "Emmanuel Okafor", rating: 5, body: "Emmanuel explained every step clearly.", createdAt: iso(-6), read: false },
  { id: "fb3", channel: "SUGGESTION", authorName: "Kemi Balogun (partner)", targetName: "Palm City", rating: null, body: "The listing says 30 plots but the brochure says 32.", createdAt: iso(-4), read: true },
  { id: "fb4", channel: "PUBLIC_REVIEW", authorName: "Fatima Yusuf", targetName: "Eden Cresent", rating: 4, body: "Good estate, roads still being finished.", createdAt: iso(-20), read: true },
];

export const leads = [
  { id: "ld1", fullName: "Ifeoma Nnaji", email: "ifeoma@example.com", phone: "+234 805 111 2233", status: "NEW", message: "Is Palm City still available?", source: "Website inquiry", propertyName: "Palm City", createdAt: iso(-1) },
  { id: "ld2", fullName: "Bola Ahmed", email: "bola@example.com", phone: "+234 806 222 3344", status: "CONTACTED", message: "", source: "Added manually", propertyName: "", createdAt: iso(-5) },
];

export const imports = [
  { id: "im1", fileName: "existing-clients.csv", kind: "clients", status: "COMPLETED_WITH_ERRORS", rows: 42, imported: 40, createdAt: iso(-12), errors: [{ row: 7, message: "Phone number is not a valid Nigerian number." }, { row: 31, message: "Email already belongs to another client." }] },
];

// Published listings from OTHER companies. Only the public marketplace mock
// shows these (the Company Admin never sees another company's data, p.5).
const otherCompany = (id, companyId, companyName, name, city, state, size, price, plots, left, image, description) => ({
  id, companyId, companyName, name, city, state, size, price, plotsTotal: plots, plotsAvailable: left,
  propertyType: "Land", lifecycleState: "PUBLISHED", isPublished: true, image: img(image), description,
  features: ["Gated estate", "Good road network"], tags: ["Serviced plots"], titleDocument: "C of O",
});
export const marketplaceExtras = [
  otherCompany("mx1", "co2", "CedarBridge Homes", "Cedar Park", "Ibadan", "Oyo", 500, 2100000, 30, 18, "kings-court", "Quiet family plots near the Ibadan ring road."),
  otherCompany("mx2", "co2", "CedarBridge Homes", "Greenfield Court", "Enugu", "Enugu", 450, 1650000, 24, 4, "royal-gardens", "Dry, level plots minutes from Enugu city centre."),
  otherCompany("mx3", "co3", "Palmcrest Realty", "Admiralty Heights", "Lekki", "Lagos", 600, 5200000, 16, 9, "the-dominion", "Premium plots on the Lekki peninsula."),
  otherCompany("mx4", "co3", "Palmcrest Realty", "Ridgeview Estate", "Ado-Ekiti", "Ekiti", 600, 1400000, 40, 33, "hilltop-view", "Hillside plots with room to grow."),
];
