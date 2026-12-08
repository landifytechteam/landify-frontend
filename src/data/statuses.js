// ---------------------------------------------------------------------------
// ONE source of truth for every status on the platform (Architecture p.4, p.8).
// `value` is what the backend sends, `label` is what people read, `help` is the
// tooltip on the badge (p.17: "status badges with tooltips"). Backend values
// are the architecture's proposals; confirm them with the backend dev.
// tone: green | gold | red | blue | grey
// ---------------------------------------------------------------------------

const list = (...items) => items.map(([value, label, tone, help]) => ({ value, label, tone, help }));

/** Listing lifecycle (p.9). Only APPROVED + published is public. */
export const LISTING_STATES = list(
  ["DRAFT", "Draft", "grey", "Being created or edited. Only your company sees it."],
  ["PENDING_APPROVAL", "Pending approval", "gold", "Waiting for a Landify Super Admin to review it."],
  ["APPROVED", "Approved", "blue", "Cleared by Landify, but not public until you publish it."],
  ["PUBLISHED", "Published", "green", "Live on landify.com."],
  ["REJECTED", "Changes requested", "red", "Landify asked for changes. Read the notes, revise and resubmit."],
  ["ARCHIVED", "Archived", "grey", "Hidden from buyers. No new purchases."],
);

/** Client KYC (p.10). */
export const KYC_STATES = list(
  ["NOT_STARTED", "Not started", "grey", "No identity check yet. Needed before reserving a plot."],
  ["PENDING", "Under review", "gold", "Your documents are being checked."],
  ["VERIFIED", "Verified", "green", "Identity confirmed. You can reserve plots."],
  ["FAILED", "Failed, retry", "red", "The check failed. Fix the issue and try again."],
  ["RESTRICTED", "Restricted", "red", "Too many failed attempts. Contact the company to continue."],
);

/** Manual payment submissions (p.12). */
export const SUBMISSION_STATES = list(
  ["SUBMITTED", "Submitted", "gold", "Receipt uploaded, waiting for the company to open it."],
  ["UNDER_REVIEW", "Under review", "blue", "The company is checking it against their bank statement."],
  ["NEEDS_INFO", "Needs info", "gold", "The company asked a question. Reply by uploading again."],
  ["VERIFIED", "Verified", "green", "Payment confirmed and added to your balance."],
  ["REJECTED", "Rejected", "red", "The payment couldn't be matched. See the reason."],
  ["REVERSED", "Reversed", "red", "A verified payment was undone, e.g. the transfer was recalled."],
);

/** Instalments in a plan's schedule. */
export const INSTALMENT_STATES = list(
  ["UPCOMING", "Upcoming", "grey", "Not due yet."],
  ["DUE", "Due", "gold", "Due now."],
  ["PART_PAID", "Part paid", "gold", "Some of it is paid; the rest is still due."],
  ["AWAITING_VERIFICATION", "Awaiting verification", "blue", "You uploaded a receipt; the company is checking it."],
  ["PAID", "Paid", "green", "Paid in full."],
  ["OVERDUE", "Overdue", "red", "Past its due date. Pay now to avoid default."],
);

/** Plans (Flex Plan; co-ownership is Phase 2). */
export const PLAN_STATES = list(
  ["RESERVED", "Reserved", "gold", "Reserved; waiting for the deposit."],
  ["ACTIVE", "Active", "green", "Payments are on track."],
  ["OVERDUE", "Overdue", "red", "One or more instalments are overdue."],
  ["DEFAULT", "In default", "red", "The grace period ended. See your options."],
  ["COMPLETED", "Paid in full", "blue", "All paid. Title documents are being prepared."],
  ["CANCELLED", "Cancelled", "grey", "This plan was cancelled."],
);

/** Documents the client sees (p.16). */
export const DOCUMENT_STATES = list(
  ["NOT_AVAILABLE", "Not yet available", "grey", "Becomes available at a later step of your plan."],
  ["PROCESSING", "Processing", "gold", "The company is preparing it."],
  ["READY", "Ready for download", "green", "You can download it now."],
);

/** Partner membership per company (p.6–7). */
export const MEMBERSHIP_STATES = list(
  ["APPLIED", "Applied", "gold", "Waiting for your company's checks."],
  ["ACTIVE", "Active", "green", "Can share links and earn commission."],
  ["SUSPENDED", "Suspended", "red", "Can't sell for your company right now."],
);

/** Client relationship with a company. */
export const CLIENT_STATES = list(
  ["ACTIVE", "Active", "green", "Buying or owns a plot."],
  ["PROSPECT", "Prospect", "grey", "Signed up or enquired; no plan yet."],
  ["RESTRICTED", "Restricted", "red", "Blocked after repeated KYC flags."],
);

/** Commission (p.8): pending → earned → paid. Blocked = self-referral. Backend: PENDING | APPROVED (= earned) | PAID | CANCELLED. */
export const COMMISSION_STATES = list(
  ["pending", "Pending", "gold", "Sale started; not earned yet."],
  ["earned", "Earned", "blue", "Earned; waiting for payout."],
  ["paid", "Paid", "green", "Paid out to you."],
  ["blocked", "Blocked", "red", "No commission: the buyer owns this referral link (self-referral)."],
  ["cancelled", "Cancelled", "grey", "This commission was cancelled, e.g. the sale fell through."],
);

/** Default path (p.14). */
export const DEFAULT_STAGES = list(
  ["OVERDUE", "Overdue", "gold", "Past due; reminders are going out."],
  ["IN_DEFAULT", "In default", "red", "Grace period ended."],
  ["FINAL_NOTICE", "Final notice", "red", "One last window to pay."],
  ["OPTION_CHOSEN", "Option chosen", "blue", "The client picked downsize, refund or top-up."],
  ["UNRESOLVED", "Needs you", "red", "No response from the client; a Company Admin must step in."],
  ["RESOLVED", "Resolved", "green", "Closed."],
);

export const DEFAULT_OPTIONS = list(
  ["DOWNSIZE", "Downsize", "blue", "A smaller plot worth what you've paid, in the same project."],
  ["REFUND", "Refund", "gold", "Money back minus the company's deduction."],
  ["TOP_UP", "Top-up", "green", "Add money to reach a plot of a meaningful size."],
);

/** Feedback channels (p.15) and who sees them. */
export const FEEDBACK_CHANNELS = list(
  ["PUBLIC_REVIEW", "Public review", "green", "Anyone browsing the listing or company."],
  ["PRIVATE", "Private feedback", "blue", "Company Admin only. Not anonymous, so they can follow up."],
  ["PARTNER", "About your sales partner", "gold", "Company Admin, on their dashboard."],
  ["SUGGESTION", "Listing suggestion", "grey", "The Company Admin who owns that listing."],
);

export const PAYMENT_MODES = list(
  ["GATEWAY", "Gateway (Paystack / Flutterwave)", "blue", "Payments confirmed automatically."],
  ["MANUAL", "Manual bank transfer", "gold", "Clients upload receipts; you verify them."],
);

/** { value, label, tone, help } for a value in one of the lists. */
export const stateOf = (states, value) =>
  states.find((s) => s.value === value) ?? { value, label: String(value ?? "–"), tone: "grey", help: "" };

/** Reservation requests (agreed 7 Dec 2026): the company confirms within 48 hours, then the buyer has 7 days to pay the deposit. */
export const RESERVATION_STATES = list(
  ["PENDING_CONFIRMATION", "Pending confirmation", "gold", "The company has 48 hours to confirm. Your plots are held meanwhile. No payment has been taken."],
  ["CONFIRMED", "Confirmed", "green", "Reserved for you. Pay the deposit within 7 days to keep it."],
  ["DECLINED", "Declined", "red", "The company couldn't confirm this reservation. See the reason."],
  ["EXPIRED", "Expired", "grey", "The time ran out, so the plots were released."],
  ["CANCELLED", "Cancelled", "grey", "This reservation was cancelled before any payment."],
  ["CONVERTED", "Plan started", "green", "Deposit verified. This reservation is now a payment plan."],
);

/** One payment as the client sees it (card via the gateway, or a bank transfer receipt). */
export const PAYMENT_STATES = list(
  ["PROCESSING", "Processing", "gold", "Being checked. Don't pay again while it's processing."],
  ["NEEDS_INFO", "Needs info", "gold", "The company asked a question about this payment."],
  ["COMPLETED", "Completed", "green", "Confirmed and applied to your balance. Your receipt is ready."],
  ["FAILED", "Failed", "red", "The payment didn't go through. No money was applied."],
  ["REJECTED", "Rejected", "red", "The company couldn't match this payment. See the reason."],
  ["REVERSED", "Reversed", "red", "A confirmed payment was undone, e.g. the transfer was recalled."],
);

/** What a client's property card says (My properties). Plans and reservations share one list. */
export const HOLDING_STATES = list(
  ["PENDING_RESERVATION", "Pending reservation", "gold", "Waiting for the company to confirm. No payment is due yet."],
  ["RESERVED", "Reserved", "gold", "Confirmed. Pay the deposit to start your plan."],
  ["ACTIVE", "Active Flex Plan", "green", "On the journey to ownership."],
  ["OVERDUE", "Overdue", "red", "A payment is overdue. Pay now to stay on track."],
  ["DEFAULT", "In default", "red", "The grace period ended. See your options."],
  ["COMPLETED", "Owned", "green", "Fully paid and allocated."],
  ["CANCELLED", "Cancelled", "grey", "This plan was cancelled."],
);
