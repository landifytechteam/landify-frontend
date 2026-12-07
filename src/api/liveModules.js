// ---------------------------------------------------------------------------
// Mock or live, one backend module at a time (Architecture Overview p.19:
// "Swap mocks for the real API one module at a time").
//
//   .env
//     VITE_USE_MOCKS=false                 → every module uses the real backend
//     VITE_LIVE_MODULES=properties,kyc     → only these use the real backend;
//                                            everything else keeps mock data
//
// Module names follow the architecture's backend modules (p.18):
// projects, properties, approvals, clients, subscriptions, kyc, plans,
// payments, defaults, partners, documents, feedback, settings, imports, account,
// public (landify.com listings + inquiries), leads, portfolio, reservations,
// admins (Super Admin → Admin access), platform (the other Super Admin screens)
// ---------------------------------------------------------------------------

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== "false";
const LIVE = (import.meta.env.VITE_LIVE_MODULES ?? "")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

export const isLive = (module) => !USE_MOCKS || LIVE.includes(module);

/**
 * Build an API object: for each module, take the real functions if that module
 * is live, otherwise the mock ones.
 *   compose({ properties: [realProps, mockProps], kyc: [realKyc, mockKyc] })
 */
export function compose(modules) {
  return Object.assign({}, ...Object.entries(modules).map(([name, [real, mock]]) => (isLive(name) ? real : mock)));
}
