import { useLocation, useNavigate } from "react-router-dom";
import { Building2 } from "lucide-react";
import { DashboardLayout } from "../../components/dashboard/DashboardLayout";
import { adminApi } from "../../context/admin/adminApi";
import { useRequest } from "../../context/hooks";
import { RefreshBadgesContext } from "../../context/superadmin/useRefreshBadges";
import { CompanyApprovalContext } from "../../context/admin/companyApproval";
import { ApprovalBanner } from "../../components/admin/ApprovalGate";
import useAuth from "../../context/useAuth";
import { Button, Notice } from "../../components/dashboard/ui";

/**
 * Company Admin shell. Loads the sidebar counts (receipts to verify, KYC to
 * review, partner applications…). Pages call useRefreshBadges() after a change
 * that moves a count, e.g. verifying a payment.
 */
export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { data: badges, reload } = useRequest(adminApi.getBadgeCounts, {});
  // Landify must approve the company before it can list anything (Super Admin → approve)
  const company = useRequest(adminApi.getCompanyStatus, user?.companyId ? { companyId: user.companyId } : null);
  const approval = {
    status: !user?.companyId ? "NO_COMPANY" : company.data ? company.data.status : company.error ? "UNKNOWN" : "LOADING",
    reason: company.data?.reason ?? "",
    reload: company.reload,
  };
  approval.canList = approval.status === "APPROVED";

  // A new Company Admin has no company yet: live company routes answer 403
  // "Company context required" until they onboard (POST /companies/onboard).
  const needsCompany = user && !user.companyId && !pathname.startsWith("/admin/onboarding");
  const banner = needsCompany ? (
    <Notice tone="gold" icon={Building2} title="Finish setting up your company">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>Your account isn't linked to a company yet, so live data (listings, leads) can't load.</span>
        <Button variant="primary" to="/admin/onboarding" className="h-9! text-xs!">Set up company</Button>
      </div>
    </Notice>
  ) : <ApprovalBanner />;

  return (
    <CompanyApprovalContext.Provider value={approval}>
    <RefreshBadgesContext.Provider value={reload}>
      <DashboardLayout
        role="admin"
        badges={badges ?? {}}
        banner={banner}
        onSearch={(q) => navigate(`/admin/properties?search=${encodeURIComponent(q)}`)}
      />
    </RefreshBadgesContext.Provider>
    </CompanyApprovalContext.Provider>
  );
}
