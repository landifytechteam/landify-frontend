import api from "../../api/axios";
import { data, first, nameOf } from "../../api/shape";
import { UPLOAD_FOLDERS, uploadPublicFile } from "../../api/cloudinary";

// ---------------------------------------------------------------------------
// The logged-in person's own account (any role). ✅ ALL LIVE (28 Nov 2026):
//   GET/PATCH /me                         { fullName, phone, country, state, bio, avatar }
//   GET/PATCH /me/notification-preferences { emailAlerts, smsAlerts, pushAlerts,
//                                           leadUpdates, paymentUpdates, systemAnnouncements }
//   PATCH /auth/change-password           { currentPassword, newPassword }  (PATCH, not PUT)
// One account per person (Architecture p.6), so every dashboard uses these calls.
// ---------------------------------------------------------------------------

/** GET /me → the shape the settings pages use. */
export function toProfile(raw = {}) {
  const company = raw.companyId && typeof raw.companyId === "object" ? raw.companyId : null;
  return {
    id: raw._id ?? raw.id,
    fullName: raw.fullName ?? "",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    country: raw.country ?? "",
    state: raw.state ?? "",
    bio: raw.bio ?? "",
    avatarUrl: raw.avatar ?? raw.avatarUrl ?? "",
    accountType: raw.accountType,
    companyId: company?._id ?? raw.companyId ?? null,
    companyName: nameOf(company, raw.companyName ?? ""),
    emailVerified: first(raw.isEmailVerified, raw.isVerified, raw.emailVerified, true),
    // GET /me currently also returns `refreshToken` (a security issue): it is deliberately not copied here.
    phoneVerified: Boolean(raw.phoneVerified),
    createdAt: raw.createdAt ?? null,
    passwordChangedAt: raw.passwordChangedAt ?? raw.passwordUpdatedAt ?? null,
  };
}

/**
 * The backend's six switches. Every role's settings page shows these, with
 * wording that fits the role (see `notificationLabels` below).
 */
export const NOTIFICATION_KEYS = ["emailAlerts", "smsAlerts", "pushAlerts", "leadUpdates", "paymentUpdates", "systemAnnouncements"];

const COMMON = {
  emailAlerts: { label: "Email", detail: "Send my notifications by email" },
  smsAlerts: { label: "SMS", detail: "Send important alerts by text message" },
  pushAlerts: { label: "In-app alerts", detail: "Show alerts while I'm using Landify" },
  systemAnnouncements: { label: "System announcements", detail: "Important account and service alerts" },
};
const BY_ROLE = {
  admin: { leadUpdates: ["Leads and inquiries", "New inquiries and lead changes"], paymentUpdates: ["Payments", "Receipts to verify and payment changes"] },
  partner: { leadUpdates: ["My clients", "New clients and changes to their purchases"], paymentUpdates: ["Payments and commissions", "Client payments and commission updates"] },
  client: { leadUpdates: ["Reservation updates", "Changes to your reservations and plots"], paymentUpdates: ["Payment reminders", "Instalments due and payments confirmed"] },
};

/** [{ key, label, detail }] for a role's settings page. */
export const notificationLabels = (role) =>
  NOTIFICATION_KEYS.map((key) => {
    const own = BY_ROLE[role]?.[key];
    return { key, ...(own ? { label: own[0], detail: own[1] } : COMMON[key] ?? { label: key, detail: "" }) };
  });

export const accountApi = {
  getProfile: async () => toProfile(await data(api.get("/me"))),
  updateProfile: async (body) => toProfile(await data(api.patch("/me", body))),
  /** Profile picture: Cloudinary (landify/profiles), then PATCH /me { avatar }. */
  async uploadAvatar(file) {
    const { url } = await uploadPublicFile(file, UPLOAD_FOLDERS.profiles);
    return toProfile(await data(api.patch("/me", { avatar: url })));
  },
  getNotificationPrefs: () => data(api.get("/me/notification-preferences")),
  updateNotificationPrefs: (changes) => data(api.patch("/me/notification-preferences", changes)),
  changePassword: (body) => data(api.patch("/auth/change-password", body)),
};
