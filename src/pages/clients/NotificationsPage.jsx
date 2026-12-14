import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, Check, House, ScanFace } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { Button, ErrorState, LoadingState, PageHeader, Panel } from "../../components/dashboard/ui";
import { useToast } from "../../components/dashboard/useToast";
import { fullDate, timeWAT } from "../../utils/format";

const Naira = () => <span className="text-lg font-semibold leading-none" aria-hidden>₦</span>;

// type → eyebrow, icon, button, and where the button goes (link = { kind, id } from the backend)
const TYPES = {
  PAYMENT_REMINDER: { label: "Payment reminder", icon: Naira, action: "Make payment", to: (l) => `/clients/plans/${l.id}/pay` },
  PAYMENT_RECEIVED: { label: "Payment received", icon: Naira, action: "View receipt", to: (l) => `/clients/payments/${l.id}` },
  PAYMENT_ISSUE: { label: "Payment update", icon: AlertTriangle, action: "View payment", to: (l) => `/clients/payments/${l.id}` },
  RESERVATION_UPDATE: { label: "Reservation update", icon: House, action: "View reservation", to: (l) => `/clients/reservations/${l.id}` },
  DOCUMENT_READY: { label: "Document ready", icon: Check, action: "View documents", to: (l) => (l.id ? `/clients/documents/${l.id}` : "/clients/documents") },
  OWNERSHIP_UPDATE: { label: "Ownership update", icon: House, action: "View property", to: (l) => `/clients/properties/${l.id}` },
  DEFAULT_NOTICE: { label: "Action needed", icon: AlertTriangle, action: "See your options", to: (l) => `/clients/default/${l.id}` },
  KYC_UPDATE: { label: "Identity check", icon: ScanFace, action: "View status", to: () => "/clients/kyc" },
};

const when = (date) => {
  const d = new Date(date);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  const same = (a, b) => a.toDateString() === b.toDateString();
  return `${same(d, today) ? "Today" : same(d, yesterday) ? "Yesterday" : fullDate(d)} · ${timeWAT(d)}`;
};

/** /clients/notifications (GET /notifications, PATCH /notifications/:id, POST /notifications/read-all). */
export default function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const refreshBadges = useRefreshBadges();
  const [tab, setTab] = useState("all");
  const { data, error, reload } = useRequest(clientApi.getNotifications, tab === "unread" ? { unread: true } : {});
  const markOne = useAction(clientApi.markNotificationRead);
  const markAll = useAction(clientApi.markAllNotificationsRead);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading notifications…" />;

  const items = Array.isArray(data) ? data : data.items ?? [];
  const unread = data.unreadCount ?? items.filter((n) => !n.read).length;

  const open = async (n) => {
    const type = TYPES[n.type];
    if (!n.read) {
      await markOne.run(n.id);
      refreshBadges();
    }
    if (type && n.link) navigate(type.to(n.link));
    else reload();
  };
  const readAll = async () => {
    if (await markAll.run()) {
      toast("All caught up.");
      refreshBadges();
      reload();
    } else toast(markAll.lastError() ?? "Couldn't mark them as read.", "error");
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" subtitle="Stay up to date on your properties, plans and payments." />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-2">
        <div role="tablist" aria-label="Show" className="flex gap-2">
          {[{ v: "all", l: "All updates" }, { v: "unread", l: `Unread (${unread})` }].map((t) => (
            <button key={t.v} type="button" role="tab" aria-selected={tab === t.v} onClick={() => setTab(t.v)}
              className={`rounded-lg px-4 py-2 text-sm ${tab === t.v ? "bg-brand-50 font-semibold text-brand-600" : "text-body hover:text-ink"}`}>{t.l}</button>
          ))}
        </div>
        <Button onClick={readAll} loading={markAll.busy} disabled={unread === 0} className="h-10! text-sm">{unread === 0 ? "All caught up" : "Mark all as read"}</Button>
      </div>

      {items.length === 0 ? (
        <Panel><p className="py-6 text-center text-sm text-body">{tab === "unread" ? "No unread notifications." : "No notifications yet. Updates about your reservations, payments and documents will appear here."}</p></Panel>
      ) : (
        <ul className="space-y-4">
          {items.map((n) => {
            const type = TYPES[n.type] ?? { label: "Update", icon: Check, action: "Open" };
            const Icon = type.icon;
            return (
              <li key={n.id} className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 sm:flex-row sm:items-center">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon className="h-5 w-5" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">{type.label}</p>
                  <p className="mt-1 font-semibold text-ink">{n.title}</p>
                  {n.body && <p className="mt-1 text-sm text-body">{n.body}</p>}
                  <p className="mt-2 text-xs text-body">{when(n.createdAt)}</p>
                </div>
                <div className="flex items-center gap-4 sm:flex-col sm:items-end">
                  {!n.read && <span className="h-2 w-2 rounded-full bg-gold-500" aria-label="Unread" />}
                  {n.link && TYPES[n.type] && <Button onClick={() => open(n)} className="h-10! text-sm">{type.action} <ArrowRight className="h-4 w-4" aria-hidden /></Button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
