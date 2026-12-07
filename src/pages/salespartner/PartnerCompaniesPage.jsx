import { useState } from "react";
import { Building2, CheckCircle2, Clock, MailOpen, Send } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { partnerApi } from "../../context/salespartner/partnerApi";
import { Button, ErrorState, LoadingState, Notice, PageHeader, Panel, StatusBadge } from "../../components/dashboard/ui";
import { SearchInput } from "../../components/dashboard/controls";
import { useToast } from "../../components/dashboard/useToast";
import { matches } from "../../api/shape";

// Where the partner stands with each company
const AFFILIATION = {
  ACTIVE: { label: "Selling for them", tone: "green" },
  APPLIED: { label: "Waiting for approval", tone: "gold" },
  INVITED: { label: "Invitation waiting", tone: "blue" },
  REJECTED: { label: "Not accepted", tone: "red" },
  SUSPENDED: { label: "Suspended", tone: "red" },
  NONE: { label: "Not joined", tone: "grey" },
};
const ORDER = ["INVITED", "ACTIVE", "APPLIED", "NONE", "REJECTED", "SUSPENDED"];

/**
 * /salespartner/companies: the companies a partner can sell for.
 * A partner joins by applying (the Company Admin approves) or by accepting an
 * invitation. Clients and commissions always belong to one company.
 *   GET /partners/companies · POST /partners/companies/:companyId/apply · POST /partners/invites/:inviteId/accept
 */
export default function PartnerCompaniesPage() {
  const toast = useToast();
  const { data, error, reload } = useRequest(partnerApi.getCompanies, {});
  const apply = useAction(partnerApi.applyToCompany);
  const accept = useAction(partnerApi.acceptInvite);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading companies…" />;

  const companies = data
    .filter((c) => matches(search, c.name, c.location))
    .sort((a, b) => ORDER.indexOf(a.affiliation) - ORDER.indexOf(b.affiliation) || a.name.localeCompare(b.name));
  const invites = data.filter((c) => c.affiliation === "INVITED");
  const joined = data.filter((c) => c.affiliation === "ACTIVE");

  const run = async (company, action, ...args) => {
    setBusyId(company.id);
    const done = await action.run(...args);
    setBusyId(null);
    if (!done) return toast(action.lastError() ?? "That didn't work. Please try again.", "error");
    toast(action === accept ? `You've joined ${company.name}.` : `Application sent to ${company.name}. Their Company Admin will review it.`);
    reload();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Companies"
        subtitle="Join the companies whose properties you want to sell. Your clients and commissions are kept per company."
      />

      {joined.length === 0 && (
        <Notice icon={Building2} title="You haven't joined a company yet">
          Apply to a company below, or accept an invitation from one. Once their Company Admin approves you, you can add clients and earn commission on their properties.
        </Notice>
      )}
      {invites.length > 0 && (
        <Notice icon={MailOpen} title={`${invites.length === 1 ? `${invites[0].name} invited you` : `${invites.length} companies invited you`}`}>
          Accept an invitation to start selling for that company straight away.
        </Notice>
      )}

      <Panel flush>
        <div className="px-5 pt-5 sm:px-6">
          <SearchInput value={search} onChange={setSearch} placeholder="Search companies by name or location" />
        </div>
        {companies.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-body">{search ? "No companies match your search." : "No companies are on Landify yet."}</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {companies.map((c) => {
              const info = AFFILIATION[c.affiliation] ?? AFFILIATION.NONE;
              const busy = busyId === c.id;
              return (
                <li key={c.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Building2 className="h-5 w-5" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{c.name}</p>
                    <p className="text-sm text-body">
                      {[c.location, c.commissionRate != null ? `${c.commissionRate}% commission` : null].filter(Boolean).join(" · ") || "Location not given"}
                    </p>
                  </div>
                  <StatusBadge tone={info.tone}>{info.label}</StatusBadge>
                  <div className="sm:w-44 sm:text-right">
                    {c.affiliation === "INVITED" && c.inviteId && (
                      <Button variant="primary" icon={CheckCircle2} loading={busy} onClick={() => run(c, accept, c.inviteId)}>Accept invitation</Button>
                    )}
                    {(c.affiliation === "NONE" || (c.affiliation === "INVITED" && !c.inviteId)) && (
                      <Button icon={Send} loading={busy} onClick={() => run(c, apply, c.id)}>Apply to join</Button>
                    )}
                    {c.affiliation === "APPLIED" && (
                      <span className="inline-flex items-center gap-1.5 text-sm text-body"><Clock className="h-4 w-4" aria-hidden /> Applied</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
