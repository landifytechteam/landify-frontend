import AccountSettingsPage from "../shared/AccountSettingsPage";
import { Landmark } from "lucide-react";
import { accountApi, notificationLabels } from "../../context/account/accountApi";
import { PayoutBankPanel } from "../../components/salespartner/PayoutBankPanel";

/** /salespartner/settings */
export default function PartnerSettingsPage() {
  return (
    <AccountSettingsPage
      api={accountApi}
      notificationTypes={notificationLabels("partner")}
      roleLabel="Sales Partner"
      profileNote="Your role and company are managed by your Company Admin."
      emailHint="Contact your Company Admin to change your email."
      extra={<PayoutBankPanel />}
      extraSections={[{ group: "Earnings", items: [{ id: "payout", label: "Payout bank account", icon: Landmark }] }]}
    />
  );
}
