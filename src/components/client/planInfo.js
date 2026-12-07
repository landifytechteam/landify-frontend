// Small helpers shared by the client pages (kept out of component files for fast refresh).

const FALLBACK_IMAGE = "/images/no-photo.svg"; // neutral "No photo yet", never a stock estate photo
export const imageOf = (x) => x?.propertyImage ?? x?.images?.[0] ?? x?.image ?? x?.property?.images?.[0] ?? FALLBACK_IMAGE;

/** Which badge a plan shows on My properties: Owned, Active Flex Plan, Overdue… */
export const holdingOf = (plan) => (plan.status === "COMPLETED" ? "COMPLETED" : plan.status);

/** "In 8 days", "today", "3 days ago". */
export function daysUntil(date) {
  const days = Math.ceil((new Date(date).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days > 1) return `in ${days} days`;
  return `${-days} day${days === -1 ? "" : "s"} ago`;
}
