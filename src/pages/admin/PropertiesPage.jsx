import { Link, useSearchParams } from "react-router-dom";
import { BadgeCheck, Plus } from "lucide-react";
import { useDebouncedValue, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { useRefreshBadges } from "../../context/superadmin/useRefreshBadges";
import { Button, ErrorState, Notice, PageHeader, Panel } from "../../components/dashboard/ui";
import { FilterBar, SearchInput, Select } from "../../components/dashboard/controls";
import { DataTable } from "../../components/dashboard/DataTable";
import { StateBadge } from "../../components/ui/StateBadge";
import { useCompanyApproval, approvalMessage } from "../../context/admin/companyApproval";
import { ListingActions } from "../../components/admin/ListingActions";
import { LISTING_STATES } from "../../data/statuses";
import { naira } from "../../utils/format";

/**
 * /admin/properties: every listing of the company, in every state (p.9: admin
 * sees all states; the public sees only Approved + Published).
 * Filters live in the URL, so dashboard links like ?state=APPROVED work.
 */
export default function PropertiesPage() {
  // No listing until Landify approves the company (see AdminLayout)
  const approval = useCompanyApproval();
  const refreshBadges = useRefreshBadges();
  const [params, setParams] = useSearchParams();
  const filters = { search: params.get("search") ?? "", state: params.get("state") ?? "" };
  const search = useDebouncedValue(filters.search);
  const { data, loading, error, reload } = useRequest(adminApi.getProperties, { ...filters, search });

  const setFilter = (key) => (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  // Approved by Landify but not published: the company decides when buyers see it
  const approvedNow = (data ?? []).filter((p) => p.lifecycleState === "APPROVED");

  const changed = () => {
    reload();
    refreshBadges();
  };

  const columns = [
    {
      key: "name", header: "Listing",
      render: (p) => (
        <Link to={p.id} className="group flex items-center gap-3">
          <img src={p.image ?? p.images?.[0]} alt="" className="h-12 w-16 shrink-0 rounded-md object-cover" />
          <span className="min-w-0">
            <span className="block font-semibold text-ink group-hover:text-brand-600 group-hover:underline">{p.name}</span>
            <span className="block text-xs text-body">{p.location}</span>
          </span>
        </Link>
      ),
    },
    { key: "state", header: "Stage", render: (p) => <StateBadge states={LISTING_STATES} value={p.lifecycleState} /> },
    { key: "price", header: "Price / plot", render: (p) => <span className="whitespace-nowrap">{naira(p.price)}</span> },
    { key: "plots", header: "Plots left", render: (p) => `${p.plotsAvailable ?? "–"} / ${p.plotsTotal ?? "–"}` },
    { key: "actions", header: <span className="sr-only">Actions</span>, render: (p) => <ListingActions property={p} compact onChanged={changed} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Properties"
        subtitle="Create listings, send them to Landify for approval, then publish. Only approved and published listings reach buyers."
        actions={
          approval.canList
            ? <Button variant="primary" icon={Plus} to="new">New listing</Button>
            : <span title={approvalMessage(approval).title}><Button variant="primary" icon={Plus} disabled>New listing</Button></span>
        }
      />
      {approvedNow.length > 0 && (
        <Notice icon={BadgeCheck} title={`Landify approved ${approvedNow.length === 1 ? approvedNow[0].name : `${approvedNow.length} listings`}`}>
          {approvedNow.length === 1 ? "It isn't public yet." : "They aren't public yet."} Publish when you're ready for buyers to see {approvedNow.length === 1 ? "it" : "them"}:{" "}
          {approvedNow.map((p, i) => (
            <span key={p.id}>{i > 0 && ", "}<Link to={p.id} className="font-semibold text-brand-600 underline-offset-2 hover:underline">{p.name}</Link></span>
          ))}
          .
        </Notice>
      )}
      <Panel flush>
        <FilterBar>
          <SearchInput value={filters.search} onChange={setFilter("search")} placeholder="Search by name or location" />
          <Select value={filters.state} onChange={setFilter("state")} options={LISTING_STATES} placeholder="All stages" className="lg:w-52" />
        </FilterBar>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable columns={columns} rows={data} loading={loading} minWidth={980} empty={Object.values(filters).some(Boolean) ? "No listings match these filters." : "No listings yet. Create your first one."} />
        )}
      </Panel>
    </div>
  );
}
