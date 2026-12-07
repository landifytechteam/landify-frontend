import AccountSettingsPage from "../shared/AccountSettingsPage";
import { accountApi, notificationLabels } from "../../context/account/accountApi";

// The backend's six switches (GET/PATCH /me/notification-preferences), worded for a Company Admin
const NOTIFICATIONS = notificationLabels("admin");

/** /admin/account: the Company Admin's own profile, notifications and password. */
export default function AdminAccountPage() {
  return (
    <AccountSettingsPage
      api={accountApi}
      notificationTypes={NOTIFICATIONS}
      roleLabel="Company Admin"
      profileNote="Company details are in Company settings. Landify staff manage admin access."
      emailHint="Email changes need a new verification code. Contact Landify support."
    />
  );
}
