import {
  Building2,
  ClipboardList,
  CreditCard,
  FileText,
  Globe,
  History,
  Home,
  LandPlot,
  LayoutGrid,
  Settings2,
  ShieldCheck,
  Users,
  Wallet,
  KeyRound,
  AlertTriangle,
  FolderKanban,
  Handshake,
  MessageSquare,
  ScanFace,
  Upload,
  UserPlus,
  Search,
  CalendarRange,
  Bell,
  UserRound,
  CircleHelp,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Sidebar + header setup for every role. The dashboard shell reads one entry
// based on the logged-in user's role, so adding a role means adding an entry.
//
// Keys must match the `role` prop passed to <DashboardLayout role="..."> in
// App.jsx: superadmin, admin (Company Admin), salespartner, client.
// `badgeKey` links a menu item to a live count passed into DashboardLayout.
// ---------------------------------------------------------------------------

export const navForRole = {
  superadmin: {
    roleLabel: "Super Admin",
    userTitle: "Super administrator",
    scopeLabel: "Platform-wide",
    workspace: { eyebrow: "Governance workspace", name: "Super Admin Console", icon: Globe },
    searchPlaceholder: "Search companies, properties or administrators",
    items: [
      { label: "Platform overview", to: "/superadmin", icon: LayoutGrid, end: true },
      { label: "Companies", to: "/superadmin/companies", icon: Building2 },
      { label: "Admin access", to: "/superadmin/admins", icon: Users },
      {
        label: "Property moderation",
        to: "/superadmin/moderation",
        icon: ShieldCheck,
        badgeKey: "moderation",
      },
      { label: "All properties", to: "/superadmin/properties", icon: LandPlot },
      { label: "Audit activity", to: "/superadmin/audit", icon: History },
      { label: "System settings", to: "/superadmin/settings", icon: Settings2 },
      { label: "Account security", to: "/superadmin/account", icon: KeyRound },
    ],
    note: {
      title: "Platform-level access",
      body: "Every governance action is recorded in the audit log.",
    },
  },

  // Built from the Architecture Overview screen map (p.17) until the designs arrive.
  admin: {
    roleLabel: "Company Admin",
    userTitle: "Company administrator",
    scopeLabel: "Your company",
    workspace: { eyebrow: "Company workspace", name: "Company Console", icon: Building2 },
    searchPlaceholder: "Search properties, clients or partners",
    items: [
      { label: "Dashboard", to: "/admin", icon: LayoutGrid, end: true },
      { label: "Projects", to: "/admin/projects", icon: FolderKanban },
      { label: "Properties", to: "/admin/properties", icon: LandPlot, badgeKey: "listings" },
      { label: "Clients", to: "/admin/clients", icon: Users },
      { label: "Reservations", to: "/admin/reservations", icon: CalendarRange },
      { label: "Subscriptions", to: "/admin/subscriptions", icon: ClipboardList },
      { label: "Sales partners", to: "/admin/partners", icon: Handshake, badgeKey: "partners" },
      { label: "Payment verification", to: "/admin/payments", icon: CreditCard, badgeKey: "payments" },
      { label: "KYC reviews", to: "/admin/kyc", icon: ScanFace, badgeKey: "kyc" },
      { label: "Default cases", to: "/admin/defaults", icon: AlertTriangle, badgeKey: "defaults" },
      { label: "Leads", to: "/admin/leads", icon: UserPlus },
      { label: "Feedback", to: "/admin/feedback", icon: MessageSquare, badgeKey: "feedback" },
      { label: "Data import", to: "/admin/imports", icon: Upload },
      { label: "Company settings", to: "/admin/settings", icon: Settings2 },
      { label: "My account", to: "/admin/account", icon: KeyRound },
    ],
    note: {
      title: "Your company only",
      body: "Every screen here shows only your company's data. Landify approves listings before you can publish them.",
    },
  },
  salespartner: {
    roleLabel: "Sales Partner",
    userTitle: "Sales partner",
    scopeLabel: "My sales",
    workspace: { eyebrow: "Partner workspace", name: "Sales Partner", icon: ClipboardList },
    searchPlaceholder: "Search properties, clients, or anything…",
    items: [
      { label: "Dashboard", to: "/salespartner", icon: LayoutGrid, end: true },
      { label: "My Clients", to: "/salespartner/clients", icon: Users },
      { label: "Properties", to: "/salespartner/properties", icon: Home },
      { label: "Commissions", to: "/salespartner/commissions", icon: Wallet },
      { label: "Companies", to: "/salespartner/companies", icon: Building2 },
      { label: "Settings", to: "/salespartner/settings", icon: Settings2 },
    ],
  },
  // Client portal redesign (Nov 2026). Identity check, Feedback and the Default case
  // screen stay, but outside the menu: KYC from Profile and the reserve flow,
  // Feedback from the help card, Default case from its notice and notification.
  client: {
    roleLabel: "Client",
    userTitle: "Client account",
    scopeLabel: "Client portal",
    workspace: { eyebrow: "Client portal", name: "My Land", icon: Home },
    searchPlaceholder: "Search properties by name or location",
    items: [
      { label: "Dashboard", to: "/clients", icon: LayoutGrid, end: true },
      { label: "Browse properties", to: "/clients/browse", icon: Search },
      { label: "My properties", to: "/clients/properties", icon: Home },
      { label: "Flex Plans", to: "/clients/plans", icon: CalendarRange },
      { label: "Payments", to: "/clients/payments", icon: Wallet },
      { label: "Documents", to: "/clients/documents", icon: FileText },
      { label: "Notifications", to: "/clients/notifications", icon: Bell, badgeKey: "notifications" },
      { label: "Profile", to: "/clients/profile", icon: UserRound },
    ],
    note: {
      title: "Here to help you",
      body: "Guidance at every step. Questions or feedback? Tell us.",
      to: "/clients/feedback",
      icon: CircleHelp,
    },
    notificationsTo: "/clients/notifications",
  },
};