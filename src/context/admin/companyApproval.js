import { createContext, useContext } from "react";

/**
 * The logged-in Company Admin's company approval, shared by every admin page.
 * AdminLayout loads it; pages read it with useCompanyApproval().
 *   status   "NO_COMPANY" | "LOADING" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "UNKNOWN"
 *   canList  true only when Landify has approved the company
 *   reason   the Super Admin's note when rejected
 *   reload() check again (e.g. after the admin hears they've been approved)
 * Until the company is approved, nothing can be listed: no new listings,
 * no submitting for approval, no publishing.
 */
export const CompanyApprovalContext = createContext({ status: "LOADING", canList: false, reason: "", reload: () => {} });

export const useCompanyApproval = () => useContext(CompanyApprovalContext);

/** The message shown wherever listing is blocked. */
export function approvalMessage({ status, reason }) {
  switch (status) {
    case "NO_COMPANY": return { title: "Set up your company first", body: "Tell us about your company. Landify reviews it before you can list properties." };
    case "REJECTED": return { title: "Your company wasn't approved", body: `${reason ? `Landify's note: ${reason}. ` : ""}You can't list properties. Contact Landify support to fix the details and be reviewed again.` };
    case "UNKNOWN": return { title: "We couldn't check your company's approval", body: "Listing stays locked until we can confirm Landify has approved your company. Try again in a moment." };
    case "LOADING": return { title: "Checking your company's approval…", body: "" };
    default: return { title: "Waiting for Landify's approval", body: "Landify is reviewing your company's details (CAC registration, contact details). You can set up projects and look around, but you can't list properties until your company is approved. We'll email you when it's done." };
  }
}
