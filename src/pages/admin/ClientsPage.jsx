import { useState } from "react";
import { Download } from "lucide-react";
import { useAction, useListState, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button, ErrorState, FormError, PageHeader, Panel } from "../../components/dashboard/ui";
import { FilterBar, SearchInput, Select } from "../../components/dashboard/controls";
import { DataTable, Pagination, Stacked } from "../../components/dashboard/DataTable";
import { Modal } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { StateBadge } from "../../components/ui/StateBadge";
import { CLIENT_STATES, KYC_STATES } from "../../data/statuses";
import { downloadCsv } from "../../utils/csv";
import { naira } from "../../utils/format";

const PAGE_SIZE = 10;

/** /admin/clients: the company's client relationships. Assign a partner, filter by status. */
export default function ClientsPage() {
  const toast = useToast();
  const list = useListState({ search: "", status: "", partnerId: "" }, PAGE_SIZE);
  const { data, loading, error, reload } = useRequest(adminApi.getClients, list.params);
  const [assigning, setAssigning] = useState(null);
  const partnerOptions = [{ value: "none", label: "No partner" }, ...(data?.partners ?? [])];

  const columns = [
    { key: "client", header: "Client", render: (c) => <Stacked main={c.fullName} sub={`${c.email} · ${c.phone}`} /> },
    { key: "status", header: "Status", render: (c) => <StateBadge states={CLIENT_STATES} value={c.status} /> },
    { key: "kyc", header: "KYC", render: (c) => <StateBadge states={KYC_STATES} value={c.kycStatus} /> },
    { key: "plans", header: "Plans · balance", render: (c) => <Stacked strong={false} main={`${c.plans} plan${c.plans === 1 ? "" : "s"}`} sub={c.plans ? `${naira(c.balance)} left to pay` : undefined} /> },
    {
      key: "partner", header: "Sales partner",
      render: (c) => (
        <button type="button" onClick={() => setAssigning(c)} className="text-left text-brand-600 hover:underline">
          {c.partnerName ?? "Assign partner"}
        </button>
      ),
    },
  ];

  const exportCsv = () =>
    downloadCsv("clients.csv", [
      { header: "Name", value: (c) => c.fullName },
      { header: "Email", value: (c) => c.email },
      { header: "Phone", value: (c) => c.phone },
      { header: "Status", value: (c) => c.status },
      { header: "KYC", value: (c) => c.kycStatus },
      { header: "Sales partner", value: (c) => c.partnerName ?? "" },
      { header: "Amount paid", value: (c) => c.amountPaid },
      { header: "Balance", value: (c) => c.balance },
    ], data?.items ?? []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients"
        subtitle="Everyone buying from your company. Assign each client a sales partner to look after them."
        actions={<Button icon={Download} onClick={exportCsv} disabled={!data?.items?.length}>Export page</Button>}
      />
      <Panel flush>
        <FilterBar>
          <SearchInput value={list.filters.search} onChange={(v) => list.setFilter("search", v)} placeholder="Search by name, email or phone" />
          <Select value={list.filters.status} onChange={(v) => list.setFilter("status", v)} options={CLIENT_STATES} placeholder="All statuses" className="lg:w-44" />
          <Select value={list.filters.partnerId} onChange={(v) => list.setFilter("partnerId", v)} options={partnerOptions} placeholder="All partners" className="lg:w-52" />
        </FilterBar>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <>
            <DataTable columns={columns} rows={data?.items} loading={loading} minWidth={900} empty={list.isFiltered ? "No clients match these filters." : "No clients yet."} />
            {data && <Pagination page={list.page} pageSize={PAGE_SIZE} total={data.total} onChange={list.setPage} noun="clients" />}
          </>
        )}
      </Panel>
      <AssignModal client={assigning} partners={data?.partners ?? []} onClose={() => setAssigning(null)} onSaved={(name) => { toast(name); setAssigning(null); reload(); }} />
    </div>
  );
}

function AssignModal({ client, partners, onClose, onSaved }) {
  const save = useAction(adminApi.assignPartner);
  const [picked, setPicked] = useState(null);
  const value = picked ?? client?.assignedPartnerId ?? "";

  const close = () => {
    setPicked(null);
    save.clearError();
    onClose();
  };
  const submit = async () => {
    if (await save.run(client.id, { partnerId: value || null })) {
      setPicked(null);
      const partner = partners.find((p) => p.value === value);
      onSaved(partner ? `${partner.label} now looks after ${client.fullName}.` : `${client.fullName} has no partner now.`);
    }
  };

  return (
    <Modal
      open={Boolean(client)}
      onClose={close}
      title={`Sales partner for ${client?.fullName ?? ""}`}
      description="Only active partners can be assigned. The partner sees this client in their workspace."
      footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" loading={save.busy} onClick={submit}>Save</Button></>}
    >
      <FormError>{save.error}</FormError>
      <Select label="Partner" value={value} onChange={setPicked} options={partners} placeholder="No partner" />
    </Modal>
  );
}
