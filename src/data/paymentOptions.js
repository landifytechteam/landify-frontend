// ---------------------------------------------------------------------------
// How a property can be paid for, and the price maths for a reservation.
// Agreed 7 Dec 2026 (docs/reservation-workflow.html):
//  - The company sets the options per property: outright allowed, instalment
//    terms from 3/6/9/12 months, and a fixed initial deposit per plot (naira).
//  - Instalment buyers pay the same total as outright buyers, monthly.
//  - The SERVER works out the real amounts; these figures are a preview only.
// ---------------------------------------------------------------------------

import { naira } from "../utils/format";

export const INSTALMENT_TERMS = [3, 6, 9, 12];

const n = (v) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

/** The property's `paymentOptions` from the backend, cleaned up. Null when not set. */
export function toPaymentOptions(raw = {}) {
  const o = raw?.paymentOptions ?? raw?.paymentStructure ?? null;
  if (!o || typeof o !== "object") return null;
  const initialDeposit = n(o.initialDeposit ?? o.depositAmount ?? o.deposit);
  const months = (o.instalmentMonths ?? o.terms ?? o.durations ?? [])
    .map(Number)
    .filter((m) => INSTALMENT_TERMS.includes(m))
    .sort((a, b) => a - b);
  const allowOutright = o.allowOutright !== false;
  // Instalments can't be priced without a deposit
  const instalmentMonths = initialDeposit > 0 ? [...new Set(months)] : [];
  if (!allowOutright && !instalmentMonths.length) return null;
  return { allowOutright, instalmentMonths, initialDeposit: initialDeposit > 0 ? initialDeposit : null };
}

/** The choices a buyer sees: "outright" and/or month counts as strings ("6"). */
export const choicesFor = (options) =>
  options ? [...(options.allowOutright ? ["outright"] : []), ...options.instalmentMonths.map(String)] : [];

export const choiceLabel = (choice) => (choice === "outright" ? "Outright purchase" : `${choice}-month instalment plan`);

/**
 * Total, deposit and monthly amounts for `plots` plots.
 * Monthly = (total − deposit) ÷ months, rounded down; the last payment takes the remainder.
 */
export function reservationMaths(price, options, choice, plots = 1) {
  const count = Math.max(1, Number(plots) || 1);
  const total = (Number(price) || 0) * count;
  if (choice === "outright") return { outright: true, plots: count, months: 0, total, deposit: total, balance: 0, monthly: 0, lastMonthly: 0 };
  const months = Number(choice) || 0;
  const deposit = Math.min(total, (options?.initialDeposit ?? 0) * count);
  const balance = total - deposit;
  const monthly = months ? Math.floor(balance / months) : 0;
  return { outright: false, plots: count, months, total, deposit, balance, monthly, lastMonthly: months ? balance - monthly * (months - 1) : 0 };
}

/** The price lines shared by the property page and the review step. */
export function breakdownRows(price, m) {
  const per = m.plots > 1 ? ` × ${m.plots} plots` : "";
  return m.outright ? [
    { label: "Price per plot", value: `${naira(price)}${per}` },
    { label: "Paid once, after confirmation", value: naira(m.total) },
  ] : [
    { label: "Price per plot", value: `${naira(price)}${per}` },
    { label: "Initial deposit", value: naira(m.deposit) },
    { label: "Balance after deposit", value: naira(m.balance) },
    { label: "Monthly instalments", value: m.lastMonthly !== m.monthly ? `${naira(m.monthly)} × ${m.months - 1}, then ${naira(m.lastMonthly)}` : `${naira(m.monthly)} × ${m.months}` },
  ];
}
