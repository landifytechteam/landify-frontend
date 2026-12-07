import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "../../components/dashboard/DashboardLayout";
import { clientApi } from "../../context/client/clientApi";
import { useRequest } from "../../context/hooks";
import { RefreshBadgesContext } from "../../context/superadmin/useRefreshBadges";

/**
 * Client portal shell. Loads the unread notification count for the sidebar
 * badge and the bell (GET /notifications/unread-count). If that route isn't on
 * the server yet, the badge simply doesn't show; the Notifications page itself
 * reports the missing route.
 */
export default function ClientLayout() {
  const navigate = useNavigate();
  const { data, reload } = useRequest(clientApi.getUnreadCount, {});
  const unread = Number(data?.count ?? data?.unread ?? 0) || 0;

  return (
    <RefreshBadgesContext.Provider value={reload}>
      <DashboardLayout
        role="client"
        badges={{ notifications: unread }}
        hasNotifications={unread > 0}
        // Only properties can be searched for now (no search route for plans or documents)
        onSearch={(q) => navigate(`/clients/browse?search=${encodeURIComponent(q)}`)}
      />
    </RefreshBadgesContext.Provider>
  );
}
