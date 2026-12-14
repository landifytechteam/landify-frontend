// ---------------------------------------------------------------------------
// How a property can be paid for, and the price maths for a purchase.
// Agreed 8 Dec 2026 (manual payments, docs/reservation-workflow.html):
//  - Outright: the property's standard price per plot, paid in full within 7 days.
//  - Instalment plans: the company offers any of 3/6/9/12 months, each with its
//    OWN price per plot and initial deposit per plot.
//  - The deposit is due within 7 days. After that the buyer pays any amounts,
//    whenever they like, as long as the balance is cleared within the plan's months.
//    There is no fixed monthly amount.
//  - The SERVER works out the real amounts; these figures are a preview only.
// ---------------------------------------------------------------------------

import { naira } from "../utils/format";

export const INSTALMENT_TERMS = [3, 6, 9, 12];
/** Days a buyer has to pay the deposit (or the full price) before the plots are released. */
export const DEPOSIT_DAYS = 7;

const n = (v) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

/**
 * The property's `paymentOptions` from the backend, cleaned up. Null when not set.
 *   { allowOutright, plans: [{ months, price, initialDeposit }] }   (amounts per plot, ₦)
 * Also reads the earlier shape { instalmentMonths, initialDeposit } (one deposit, standard price).
 */
export function toPaymentOptions(raw = {}) {
  const o = raw?.paymentOptions ?? raw?.paymentStructure ?? null;
  if (!o || typeof o !== "object") return null;
  const standard = n(raw?.pricePerPlot ?? raw?.price);
  const listed = Array.isArray(o.plans)
    ? o.plans.map((p) => ({ months: Number(p.months ?? p.durationMonths), price: n(p.price ?? p.pricePerPlot ?? p.totalPrice), initialDeposit: n(p.initialDeposit ?? p.deposit) }))
    : (o.instalmentMonths ?? []).map((m) => ({ months: Number(m), price: standard, initialDeposit: n(o.initialDeposit) }));
  const plans = listed
    .filter((p) => INSTALMENT_TERMS.includes(p.months) && p.price > 0 && p.initialDeposit > 0 && p.initialDeposit < p.price)
    .filter((p, i, all) => all.findIndex((x) => x.months === p.months) === i)
    .sort((a, b) => a.months - b.months);
  const allowOutright = o.allowOutright !== false;
  if (!allowOutright && !plans.length) return null;
  return { allowOutright, plans };
}

/** The choices a buyer sees: "outright" and/or month counts as strings ("6"). */
export const choicesFor = (options) =>
  options ? [...(options.allowOutright ? ["outright"] : []), ...options.plans.map((p) => String(p.months))] : [];

export const choiceLabel = (choice) => (choice === "outright" ? "Outright payment" : `${choice}-month instalment plan`);

/** Total, deposit (due within 7 days) and balance for `plots` plots. */
export function reservationMaths(price, options, choice, plots = 1) {
  const count = Math.max(1, Number(plots) || 1);
  if (choice === "outright") {
    const total = (Number(price) || 0) * count;
    return { outright: true, plots: count, months: 0, pricePerPlot: Number(price) || 0, total, deposit: total, balance: 0 };
  }
  const plan = options?.plans?.find((p) => String(p.months) === String(choice));
  const pricePerPlot = plan?.price ?? (Number(price) || 0);
  const total = pricePerPlot * count;
  const deposit = Math.min(total, (plan?.initialDeposit ?? 0) * count);
  return { outright: false, plots: count, months: Number(choice) || 0, pricePerPlot, total, deposit, balance: total - deposit };
}

/** The price lines shared by the property page and the review step. */
export function breakdownRows(m) {
  const per = m.plots > 1 ? ` × ${m.plots} plots` : "";
  return m.outright ? [
    { label: "Price per plot", value: `${naira(m.pricePerPlot)}${per}` },
    { label: `Pay in full within ${DEPOSIT_DAYS} days`, value: naira(m.total) },
  ] : [
    { label: "Plan price per plot", value: `${naira(m.pricePerPlot)}${per}` },
    { label: `Initial deposit, within ${DEPOSIT_DAYS} days`, value: naira(m.deposit) },
    { label: `Balance, any amounts within ${m.months} months`, value: naira(m.balance) },
  ];
}
