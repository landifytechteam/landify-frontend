import { useState } from "react";
import { Link } from "react-router-dom";
import { FolderPlus, Pencil, Trash2 } from "lucide-react";
import { useAction, useRequest } from "../../context/hooks";
import { adminApi } from "../../context/admin/adminApi";
import { Button, ErrorState, FormError, PageHeader, Panel } from "../../components/dashboard/ui";
import { Field } from "../../components/dashboard/controls";
import { DataTable, Stacked } from "../../components/dashboard/DataTable";
import { Modal } from "../../components/dashboard/Modal";
import { useToast } from "../../components/dashboard/useToast";
import { fullDate, naira } from "../../utils/format";
import { useDraft } from "../../context/useDraft";
import { DraftNotice } from "../../components/ui/DraftNotice";
import { ImageUploader } from "../../components/admin/ImageUploader";

const EMPTY = { name: "", location: "", corridor: "", launchDate: "", basePrice: "", appreciationRate: "", photos: [] };

/** /admin/projects: estates that group properties (Company → Projects → Properties). */
export default function ProjectsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useRequest(adminApi.getProjects, {});
  const remove = useAction(adminApi.deleteProject);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, project = edit

  const del = async (p) => {
    if (!window.confirm(`Delete the project "${p.name}"? This can't be undone.`)) return;
    if (await remove.run(p.id)) {
      toast(`"${p.name}" deleted.`);
      reload();
    } else toast(remove.lastError() ?? "Couldn't delete the project.", "error");
  };

  const columns = [
    { key: "name", header: "Project", render: (p) => <Stacked main={p.name} sub={[p.location, p.corridor].filter(Boolean).join(" · ")} /> },
    { key: "launch", header: "Launched", render: (p) => (p.launchDate ? fullDate(p.launchDate) : "–") },
    { key: "price", header: "Base price / plot", render: (p) => (p.basePrice ? naira(p.basePrice) : "–") },
    { key: "growth", header: "Appreciation", render: (p) => (p.appreciationRate ? `${p.appreciationRate}% / yr` : "–") },
    {
      key: "plots", header: "Properties · plots",
      render: (p) => (
        <Link to={`../properties?projectId=${p.id}`} relative="path" className="text-brand-600 hover:underline">
          {p.propertyCount} · {p.plotsAvailable}/{p.plotCount} available
        </Link>
      ),
    },
    {
      key: "actions", header: <span className="sr-only">Actions</span>, className: "w-28",
      render: (p) => (
        <div className="flex gap-1">
          <button type="button" onClick={() => setEditing(p)} className="rounded p-2 text-body hover:bg-canvas hover:text-ink" aria-label={`Edit ${p.name}`}>
            <Pencil className="h-4 w-4" />
          </button>
          {/* Disabled actions explain why (Architecture p.17) */}
          <span title={p.propertyCount ? "Can't delete: this project still has properties." : `Delete ${p.name}`}>
            <button type="button" disabled={p.propertyCount > 0} onClick={() => del(p)} className="rounded p-2 text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-body/40 disabled:hover:bg-transparent" aria-label={`Delete ${p.name}`}>
              <Trash2 className="h-4 w-4" />
            </button>
          </span>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        subtitle="Estates that group your properties. Plot counts add up from the properties inside each project."
        actions={<Button variant="primary" icon={FolderPlus} onClick={() => setEditing({})}>New project</Button>}
      />
      <Panel flush>
        {error && !data ? (
          <div className="px-6 pb-6"><ErrorState message={error} onRetry={reload} /></div>
        ) : (
          <DataTable columns={columns} rows={data} loading={loading} minWidth={820} empty="No projects yet. Create one, then add properties to it." />
        )}
      </Panel>
      <ProjectModal project={editing} onClose={() => setEditing(null)} onSaved={(p) => { toast(`"${p.name}" saved.`); setEditing(null); reload(); }} />
    </div>
  );
}

function ProjectModal({ project, onClose, onSaved }) {
  const isNew = !project?.id;
  const save = useAction(isNew ? adminApi.createProject : (body) => adminApi.updateProject(project.id, body));
  // `key` on the form resets its fields each time a different project opens
  return (
    <Modal open={Boolean(project)} onClose={onClose} title={isNew ? "New project" : `Edit ${project?.name}`}>
      {project && <ProjectForm key={project.id ?? "new"} project={project} save={save} onCancel={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function ProjectForm({ project, save, onCancel, onSaved }) {
  const [form, setForm, draft] = useDraft(`admin:project:${project.id ?? "new"}`, () => ({ ...EMPTY, ...project, launchDate: project.launchDate?.slice(0, 10) ?? "" }));
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = "Give the project a name.";
    if (!form.location.trim()) next.location = "Where is it?";
    setErrors(next);
    if (Object.keys(next).length) return;
    const body = {
      name: form.name.trim(), location: form.location.trim(), corridor: form.corridor.trim(), photos: form.photos,
      launchDate: form.launchDate ? new Date(form.launchDate).toISOString() : null,
      basePrice: form.basePrice ? Number(form.basePrice) : null,
      appreciationRate: form.appreciationRate ? Number(form.appreciationRate) : null,
    };
    const saved = await save.run(body);
    if (!saved) return;
    draft.clear();
    onSaved(saved);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <DraftNotice draft={draft} />
      <FormError>{save.error}</FormError>
      <Field label="Project name" value={form.name} onChange={set("name")} error={errors.name} placeholder="e.g. Lekki Gardens Phase 2" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Location" value={form.location} onChange={set("location")} error={errors.location} placeholder="Lekki, Lagos" />
        <Field label="Corridor (optional)" value={form.corridor} onChange={set("corridor")} placeholder="Lekki–Epe corridor" />
        <Field label="Launch date" type="date" value={form.launchDate} onChange={set("launchDate")} />
        <Field label="Base price per plot (₦)" type="number" min="0" value={form.basePrice ?? ""} onChange={set("basePrice")} />
        <Field label="Yearly appreciation (%)" type="number" min="0" step="0.1" value={form.appreciationRate ?? ""} onChange={set("appreciationRate")} />
      </div>
      <ImageUploader
        value={form.photos ?? []}
        onChange={(photos) => setForm((f) => ({ ...f, photos }))}
        upload={adminApi.uploadImage}
        max={6}
        hint="The offer's flyer or design. JPG, PNG or WebP, up to 5 MB each. The first image is the cover."
      />
      <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" loading={save.busy}>Save project</Button>
      </div>
    </form>
  );
}
