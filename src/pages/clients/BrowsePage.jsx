import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useRequest } from "../../context/hooks";
import { clientApi } from "../../context/client/clientApi";
import { Button, ErrorState, LoadingState, PageHeader, Panel, StatusBadge } from "../../components/dashboard/ui";
import { SearchInput, Select } from "../../components/dashboard/controls";
import { Pagination } from "../../components/dashboard/DataTable";
import { Reveal } from "../../components/ui/Reveal";
import { naira } from "../../utils/format";

const PAGE_SIZE = 6;
const LIMITED = 5; // "Limited availability" at this many plots or fewer

const PRICES = [
  { value: "0-2000000", label: "Under ₦2m" },
  { value: "2000000-3000000", label: "₦2m – ₦3m" },
  { value: "3000000-5000000", label: "₦3m – ₦5m" },
  { value: "5000000-", label: "Over ₦5m" },
];
const SIZES = [
  { value: "0-400", label: "Up to 400 sqm" },
  { value: "401-600", label: "401 – 600 sqm" },
  { value: "601-", label: "Over 600 sqm" },
];
const AVAILABILITY = [
  { value: "available", label: "Available" },
  { value: "limited", label: "Limited availability" },
];
const SORTS = [
  { value: "recommended", label: "Sort by: Recommended" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "newest", label: "Newest first" },
];

const inRange = (value, range) => {
  if (!range) return true;
  if (value == null) return false;
  const [min, max] = range.split("-").map((n) => (n === "" ? null : Number(n)));
  return value >= (min ?? 0) && (max == null || value <= max);
};
const isSold = (p) => String(p.status).toUpperCase() === "SOLD" || p.plotsAvailable === 0;
const isLimited = (p) => String(p.status).toUpperCase() === "RESERVED" || (p.plotsAvailable != null && p.plotsAvailable <= LIMITED);

/**
 * /clients/browse: approved + published land (GET /public/properties, ✅ live).
 * The server only filters by city/companyId/propertyType, so search, price,
 * size, availability, sort and pages are done here on the full list.
 */
export default function BrowsePage() {
  const [params, setParams] = useSearchParams();
  const { data, error, reload } = useRequest(clientApi.getAvailableProperties, {});
  const [draft, setDraft] = useState(params.get("search") ?? "");
  const [filters, setFilters] = useState({ location: "", price: "", size: "", availability: "", sort: "recommended" });
  const [page, setPage] = useState(1);
  const search = params.get("search") ?? "";

  const set = (key) => (value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1); };
  const runSearch = (e) => {
    e?.preventDefault();
    setParams(draft.trim() ? { search: draft.trim() } : {});
    setPage(1);
  };
  const reset = () => {
    setDraft("");
    setParams({});
    setFilters({ location: "", price: "", size: "", availability: "", sort: "recommended" });
    setPage(1);
  };

  const locations = useMemo(() => [...new Set((data ?? []).map((p) => p.state || p.city).filter(Boolean))].sort(), [data]);

  const shown = useMemo(() => {
    const q = search.toLowerCase();
    const list = (data ?? [])
      .filter((p) => !isSold(p))
      .filter((p) => !q || `${p.name} ${p.location} ${p.address}`.toLowerCase().includes(q))
      .filter((p) => !filters.location || p.state === filters.location || p.city === filters.location)
      .filter((p) => inRange(p.price, filters.price))
      .filter((p) => inRange(p.plotSize, filters.size))
      .filter((p) => !filters.availability || (filters.availability === "limited" ? isLimited(p) : !isLimited(p)));
    const sorters = {
      "price-asc": (a, b) => a.price - b.price,
      "price-desc": (a, b) => b.price - a.price,
      newest: (a, b) => new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0),
    };
    return sorters[filters.sort] ? [...list].sort(sorters[filters.sort]) : list;
  }, [data, search, filters]);

  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState label="Loading available properties…" />;

  const pageItems = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <PageHeader title="Browse properties" subtitle="Discover approved properties. Find a place to build your future." />

      <Panel>
        <form onSubmit={runSearch} className="flex flex-col gap-3 lg:flex-row">
          <SearchInput value={draft} onChange={setDraft} placeholder="Search by estate name or location…" className="flex-1" />
          <div className="flex gap-3">
            <Button type="submit" variant="primary" className="flex-1 lg:w-44">Search properties</Button>
            <Button onClick={reset} className="lg:w-32">Reset</Button>
          </div>
        </form>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={filters.location} onChange={set("location")} options={locations} placeholder="All locations" />
          <Select value={filters.price} onChange={set("price")} options={PRICES} placeholder="Any price" />
          <Select value={filters.size} onChange={set("size")} options={SIZES} placeholder="Any plot size" />
          <Select value={filters.availability} onChange={set("availability")} options={AVAILABILITY} placeholder="Available plots" />
        </div>
      </Panel>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <p className="font-semibold text-ink">{shown.length} propert{shown.length === 1 ? "y" : "ies"}</p>
          <StatusBadge tone="green">Approved &amp; published only</StatusBadge>
        </div>
        <Select value={filters.sort} onChange={set("sort")} options={SORTS} className="sm:w-56" />
      </div>

      {shown.length === 0 ? (
        <Panel>
          <p className="py-6 text-center text-sm text-body">
            {data.length === 0 ? "No properties are listed yet. Check back soon." : "No properties match these filters."}{" "}
            {data.length > 0 && <button type="button" onClick={reset} className="font-semibold text-brand-600 hover:underline">Clear filters</button>}
          </p>
        </Panel>
      ) : (
        <>
          <div className="reveal-stagger grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {pageItems.map((p) => <Reveal key={p.id}><PropertyCard p={p} /></Reveal>)}
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <Pagination page={page} pageSize={PAGE_SIZE} total={shown.length} onChange={setPage} noun="approved properties" />
          </div>
        </>
      )}
    </div>
  );
}

function PropertyCard({ p }) {
  const limited = isLimited(p);
  const plotsLine = p.plotsAvailable == null ? null : limited ? `${p.plotsAvailable} plot${p.plotsAvailable === 1 ? "" : "s"} remaining` : `${p.plotsAvailable} plots available`;
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-white transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_-20px_rgba(19,38,30,0.45)]">
      <div className="relative aspect-16/10 overflow-hidden">
        <img src={p.images[0]} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        <span className={`absolute left-3 top-3 rounded-md px-2.5 py-1 text-xs font-medium ${limited ? "bg-[#f6ecc9] text-[#8a6a10]" : "bg-white text-brand-600"}`}>
          {limited ? "Limited availability" : "Available"}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-ink">{p.name}</h3>
        <p className="mt-1 text-sm text-body">{[p.location, p.plotSize && `${p.plotSize} sqm`].filter(Boolean).join(" · ")}</p>
        <p className="mt-3 text-2xl font-semibold text-brand-600">{naira(p.price)}</p>
        <p className="mb-4 mt-1 text-xs text-body">Per plot · Flex Plans available</p>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
          <span className={`text-xs ${limited ? "text-[#8a6a10]" : "text-brand-600"}`}>{plotsLine}</span>
          <Link to={p.id} className="inline-flex h-10 items-center gap-1.5 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
            View details <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}
