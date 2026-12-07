// ---------------------------------------------------------------------------
// A listing's stage in the approval flow (Architecture p.9):
//   Draft → Pending approval (submitted) → Approved by Landify → Published (by the company)
//   Pending approval → Rejected (back to the company with notes) · Approved/Published → Archived
//
// Who decides what buyers see: THE SERVER (decided 4 Dec 2026). The public
// site and the partner property list show whatever /public/properties and
// /partners/properties return, hiding only listings marked isArchived. The
// backend must make those routes return published listings only.
// listingStage() is for the company's own screens (badges, which buttons show).
// A listing with no stage recorded counts as a Draft there.
// ---------------------------------------------------------------------------
import { first, upper } from "./shape";

const STAGES = {
  DRAFT: "DRAFT",
  PENDING: "PENDING_APPROVAL", PENDING_APPROVAL: "PENDING_APPROVAL", SUBMITTED: "PENDING_APPROVAL", UNDER_REVIEW: "PENDING_APPROVAL",
  APPROVED: "APPROVED",
  PUBLISHED: "PUBLISHED", LIVE: "PUBLISHED",
  REJECTED: "REJECTED", CHANGES_REQUESTED: "REJECTED",
  ARCHIVED: "ARCHIVED",
};

/** The listing's stage, read from whichever field the backend uses. Unknown → DRAFT. */
export function listingStage(raw = {}) {
  if (raw.isArchived === true) return "ARCHIVED";
  // The backend keeps Landify's review in approvalStatus and the company's own publish in isPublished
  if (raw.isPublished === true && !raw.lifecycleState) return "PUBLISHED";
  const named = first(raw.lifecycleState, raw.listingStatus, raw.approvalStatus, raw.moderationStatus, raw.publicationStatus, raw.lifecycle);
  if (named) return STAGES[upper(named)] ?? upper(named);
  const status = upper(raw.status); // AVAILABLE / RESERVED / SOLD say nothing about approval
  if (STAGES[status]) return STAGES[status];
  return "DRAFT";
}

/**
 * For lists that are already public (/public/properties, /partners/properties):
 * the server chose them, so only an archived listing is held back.
 */
export const isPublicListing = (raw) => raw?.isArchived !== true;
