'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  BriefcaseBusiness,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  ImagePlus,
  Video,
  FileCheck,
  CheckCircle,
  LoaderCircle,
  Eye,
  Archive,
  Clock,
  Upload,
  AlertTriangle,
} from 'lucide-react';

// ===========================================
// TYPES
// ===========================================

type ServiceStatus = 'draft' | 'published' | 'archived';

interface ServiceMedia {
  url: string;
  publicId: string;
  resourceType: 'image' | 'video';
  format: string;
  altText: string;
}

interface ServiceRecord {
  id: string;
  title: string;
  slug: string;
  description: string;
  scopeOfServices: string[];
  projectMatchKeywords: string[];
  media: ServiceMedia | null;
  relatedDocumentations: string[];
  status: ServiceStatus;
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface ServiceStats {
  total: number;
  draft: number;
  published: number;
  archived: number;
}

interface ServiceForm {
  title: string;
  description: string;
  scopeText: string;
  projectKeywordsText: string;
  media: ServiceMedia | null;
  altText: string;
  documentsText: string;
  status: ServiceStatus;
  sortOrder: number;
}

// ===========================================
// STARTER SERVICE SUGGESTIONS
// ===========================================

const starterServices = [
  'Sign & Seal for FDAS',
  'Sign & Seal for CCTV',
  'Sign & Seal for Solar PV System',
  'Sign & Seal for EV',
  'Sign & Seal for Audio',
  'Sign & Seal for Data',
  'Sign & Seal for BioMed',
  'Sign & Seal for Fiber Optics',
];

const starterDocumentations = [
  'Electronic Plans',
  'Electronics Permit',
  'Technical Specifications',
  'FDAS Battery Calculations',
  'FDAS Matrix',
  'Bill of Quantities (BoQ)',
  'Certificate of Completion (COC)',
  'LGU Electronics Permit Requirements',
  'Electronics As-Built Plans',
];

// ===========================================
// CONSTANTS
// ===========================================

const emptyStats: ServiceStats = {
  total: 0,
  draft: 0,
  published: 0,
  archived: 0,
};

function blankForm(): ServiceForm {
  return {
    title: '',
    description: '',
    scopeText: '',
    projectKeywordsText: '',
    media: null,
    altText: '',
    documentsText: '',
    status: 'draft',
    sortOrder: 0,
  };
}

function formatDate(value: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function statusClass(status: ServiceStatus) {
  if (status === 'published') {
    return 'bg-emerald-400/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/20';
  }

  if (status === 'archived') {
    return 'bg-slate-400/10 text-slate-300 ring-1 ring-inset ring-white/10';
  }

  return 'bg-amber-400/15 text-amber-300 ring-1 ring-inset ring-amber-400/20';
}

// ===========================================
// MAIN PAGE
// ===========================================

export default function AdminServicesPage() {
  const router = useRouter();

  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [stats, setStats] = useState<ServiceStats>(emptyStats);

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingService, setEditingService] =
    useState<ServiceRecord | null>(null);

  const [form, setForm] = useState<ServiceForm>(blankForm);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ===========================================
  // LOAD SERVICES
  // ===========================================

  const loadServices = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);

    try {
      const response = await fetch(
        `/api/admin/services?status=${encodeURIComponent(filter)}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to load services.');
      }

      setServices(result.services ?? []);
      setStats({
        ...emptyStats,
        ...result.stats,
      });

      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load services.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, router]);

  useEffect(() => {
    void loadServices();
  }, [loadServices]);

  // ===========================================
  // UPDATE FORM FIELD
  // ===========================================

  function updateField<K extends keyof ServiceForm>(
    field: K,
    value: ServiceForm[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // ===========================================
  // OPEN CREATE FORM
  // ===========================================

  function openCreateForm(suggestedTitle = '') {
    setEditingService(null);

    setForm({
      ...blankForm(),
      title: suggestedTitle,
    });

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // ===========================================
  // OPEN EDIT FORM
  // ===========================================

  function openEditForm(service: ServiceRecord) {
    setEditingService(service);

    setForm({
      title: service.title,
      description: service.description,
      scopeText: (service.scopeOfServices ?? []).join('\n'),
      projectKeywordsText: (service.projectMatchKeywords ?? []).join('\n'),
      media: service.media,
      altText: service.media?.altText ?? '',
      documentsText: service.relatedDocumentations.join('\n'),
      status: service.status,
      sortOrder: service.sortOrder,
    });

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // ===========================================
  // UPLOAD IMAGE OR VIDEO
  // ===========================================

  async function handleMediaUpload(file: File) {
    setUploading(true);
    setError('');
    setSuccess('');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/admin/services/upload', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Media upload failed.');
      }

      setForm((current) => ({
        ...current,
        media: result.media,
        altText: current.altText || current.title,
      }));

      setSuccess(
        `${file.type.startsWith('video/') ? 'Video' : 'Image'} uploaded successfully.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to upload media.'
      );
    } finally {
      setUploading(false);
    }
  }

  // ===========================================
  // SAVE SERVICE
  // ===========================================

  async function handleSaveService(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError('');
    setSuccess('');

    const scopeOfServices = [
      ...new Set(
        form.scopeText
          .split('\n')
          .map((item) => item.trim())
          .filter(Boolean)
      ),
    ];

    const projectMatchKeywords = [
      ...new Set(
        form.projectKeywordsText
          .split('\n')
          .map((item) => item.trim())
          .filter(Boolean)
      ),
    ];

    const relatedDocumentations = [
      ...new Set(
        form.documentsText
          .split('\n')
          .map((item) => item.trim())
          .filter(Boolean)
      ),
    ];

    if (scopeOfServices.length > 30) {
      setError('A service can have a maximum of 30 scope items.');
      return;
    }

    if (projectMatchKeywords.length > 30) {
      setError('A service can have a maximum of 30 project matching keywords.');
      return;
    }

    if (relatedDocumentations.length > 30) {
      setError('A service can have a maximum of 30 documentations.');
      return;
    }

    if (
      form.status === 'published' &&
      (!form.media || form.description.trim().length < 10)
    ) {
      setError(
        'A published service needs an image or video and a description of at least 10 characters.'
      );
      return;
    }

    setSaving(true);

    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        scopeOfServices,
        projectMatchKeywords,
        media: form.media
          ? {
              ...form.media,
              altText: form.altText.trim(),
            }
          : null,
        relatedDocumentations,
        status: form.status,
        sortOrder: Number(form.sortOrder) || 0,
      };

      const response = await fetch('/api/admin/services', {
        method: editingService ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          editingService
            ? { id: editingService.id, ...payload }
            : payload
        ),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to save service.'
        );
      }

      setShowForm(false);
      setEditingService(null);
      setForm(blankForm());

      setSuccess(
        editingService
          ? 'Service updated successfully.'
          : 'New service created successfully.'
      );

      await loadServices(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save service.'
      );
    } finally {
      setSaving(false);
    }
  }

  // ===========================================
  // DELETE SERVICE
  // ===========================================

  async function handleDeleteService(service: ServiceRecord) {
    const confirmed = window.confirm(
      `Delete "${service.title}"?\n\nThis also removes its associated media from Cloudinary. This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(service.id);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/admin/services?id=${encodeURIComponent(service.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to delete service.');
      }

      setSuccess('Service deleted successfully.');
      await loadServices(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete service.'
      );
    } finally {
      setDeletingId('');
    }
  }

  // ===========================================
  // REFRESH
  // ===========================================

  function handleRefresh() {
    setRefreshing(true);
    setSuccess('');
    void loadServices(false);
  }

  // ===========================================
  // FILTER SERVICES
  // ===========================================

  const filteredServices = services.filter((service) => {
    const query = search.trim().toLowerCase();

    if (!query) return true;

    return (
      service.title.toLowerCase().includes(query) ||
      service.description.toLowerCase().includes(query) ||
      (service.scopeOfServices ?? []).some((item) => item.toLowerCase().includes(query)) ||
      (service.projectMatchKeywords ?? []).some((item) => item.toLowerCase().includes(query)) ||
      service.relatedDocumentations.some((document) =>
        document.toLowerCase().includes(query)
      )
    );
  });

  // ===========================================
  // STAT CARDS
  // ===========================================

  const statCards = [
    {
      label: 'Total Services',
      value: stats.total,
      icon: BriefcaseBusiness,
      color: 'text-blue-300',
      background: 'bg-blue-500/10',
    },
    {
      label: 'Published',
      value: stats.published,
      icon: CheckCircle,
      color: 'text-emerald-300',
      background: 'bg-emerald-500/10',
    },
    {
      label: 'Draft',
      value: stats.draft,
      icon: Clock,
      color: 'text-amber-300',
      background: 'bg-amber-500/10',
    },
    {
      label: 'Archived',
      value: stats.archived,
      icon: Archive,
      color: 'text-slate-300',
      background: 'bg-slate-500/15',
    },
  ];

  // ===========================================
  // PAGE UI
  // ===========================================

  return (
    <main className="min-h-screen bg-[#071327]">

      {/* HEADER */}
      <header className="border-b border-amber-400/20 bg-[#08172b]">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-6 sm:flex-row sm:items-center sm:px-8">

          <div>
            <h1 className="text-2xl font-bold text-white">
              Services Management
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              Manage service details, scope, media, documentation requirements, and public project matching.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0b1b31] px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'animate-spin' : ''}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => openCreateForm()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-blue-400"
            >
              <Plus size={17} />
              Add New Service
            </button>

          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-6 px-5 py-8 sm:px-8">

        {/* NOTICES */}
        {error && !showForm && (
          <div className="rounded-lg border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            {success}
          </div>
        )}

        {/* STATISTICS */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;

            return (
              <article
                key={card.label}
                className="rounded-xl border border-white/10 bg-[#0b1b31] p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">
                      {card.label}
                    </p>

                    <h2 className="mt-3 text-3xl font-bold text-white">
                      {loading ? '—' : card.value}
                    </h2>
                  </div>

                  <div
                    className={`grid h-11 w-11 place-items-center rounded-xl ${card.background} ${card.color}`}
                  >
                    <Icon size={21} />
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* STARTER SUGGESTIONS */}
        <section className="rounded-xl border border-blue-400/20 bg-blue-500/10 p-5">
          <h2 className="font-bold text-blue-100">
            Suggested PECE Service Categories
          </h2>

          <p className="mt-1 text-xs text-blue-200">
            Use these shortcuts to create your client's initial services. Each entry can be edited later.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {starterServices.map((title) => (
              <button
                key={title}
                type="button"
                onClick={() => openCreateForm(title)}
                className="rounded-full border border-blue-400/25 bg-[#0b1b31] px-3 py-2 text-xs font-semibold text-blue-300 transition hover:bg-blue-400/15"
              >
                <Plus size={12} className="mr-1 inline" />
                {title}
              </button>
            ))}
          </div>
        </section>

        {/* FILTERS */}
        <section className="rounded-xl border border-white/10 bg-[#0b1b31] p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

            <div>
              <h2 className="font-bold text-white">
                Service Records
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Search and manage every service entry.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">

              <div className="relative sm:w-80">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search services..."
                  className="w-full rounded-lg border border-white/10 py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500 bg-[#071a2f] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="rounded-lg border border-white/10 bg-[#0b1b31] px-4 py-3 text-sm text-slate-200 outline-none focus:border-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>

            </div>
          </div>
        </section>

        {/* SERVICE TABLE */}
        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0b1b31] shadow-sm">

          <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
            <div>
              <h2 className="font-bold text-white">
                All Services
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Only published services are displayed on the public website.
              </p>
            </div>

            <span className="rounded-full bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-300">
              {filteredServices.length} records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">

              <thead className="bg-[#10243d]">
                <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-4">Service</th>
                  <th className="px-5 py-4">Media</th>
                  <th className="px-5 py-4">Documentations</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Updated</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5">

                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <LoaderCircle
                        size={28}
                        className="mx-auto animate-spin text-blue-300"
                      />

                      <p className="mt-3 text-sm text-slate-400">
                        Loading services...
                      </p>
                    </td>
                  </tr>
                ) : filteredServices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <BriefcaseBusiness
                        size={36}
                        className="mx-auto text-slate-400"
                      />

                      <p className="mt-3 font-semibold text-slate-200">
                        No services found.
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Add a new service using the button above or the suggested categories.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredServices.map((service) => (
                    <tr
                      key={service.id}
                      className="transition hover:bg-white/5"
                    >

                      <td className="px-5 py-4">
                        <strong className="block max-w-[260px] text-sm text-slate-100">
                          {service.title}
                        </strong>

                        <p className="mt-1 max-w-[260px] truncate text-[10px] text-slate-400">
                          {service.description || 'No description yet.'}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        {service.media ? (
                          <span className="inline-flex items-center gap-2 text-xs text-slate-300">
                            {service.media.resourceType === 'video' ? (
                              <Video size={16} className="text-blue-300" />
                            ) : (
                              <Eye size={16} className="text-blue-300" />
                            )}

                            {service.media.resourceType === 'video'
                              ? 'Video uploaded'
                              : 'Image uploaded'}
                          </span>
                        ) : (
                          <span className="text-xs text-amber-300">
                            No media
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-2 text-xs text-slate-300">
                          <FileCheck size={15} />
                          {service.relatedDocumentations.length} items
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase ${statusClass(service.status)}`}
                        >
                          {service.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-400">
                        {formatDate(service.updatedAt)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">

                          <button
                            type="button"
                            onClick={() => openEditForm(service)}
                            disabled={Boolean(deletingId)}
                            title="Edit Service"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-300 transition hover:border-blue-300/50 hover:bg-blue-500/10 hover:text-blue-200 disabled:opacity-50"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteService(service)}
                            disabled={Boolean(deletingId)}
                            title="Delete Service"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-red-300 transition hover:border-red-300/50 hover:bg-red-500/10 disabled:opacity-50"
                          >
                            {deletingId === service.id ? (
                              <LoaderCircle
                                size={15}
                                className="animate-spin"
                              />
                            ) : (
                              <Trash2 size={15} />
                            )}
                          </button>

                        </div>
                      </td>

                    </tr>
                  ))
                )}

              </tbody>
            </table>
          </div>

          <div className="border-t border-white/10 px-6 py-4">
            <p className="text-xs text-slate-400">
              Service media is stored in Cloudinary. Draft and archived services are not visible to public visitors.
            </p>
          </div>

        </section>
      </div>

      {/* =====================================
          ADD / EDIT SERVICE MODAL
      ====================================== */}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-3 backdrop-blur-sm">

          <div className="max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-[#0b1b31] shadow-2xl">

            {/* MODAL HEADER */}
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#0b1b31] px-6 py-5">

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300">
                  PECE SERVICE MANAGEMENT
                </p>

                <h2 className="mt-1 text-lg font-bold text-white">
                  {editingService ? 'Edit Service' : 'Add New Service'}
                </h2>

                <p className="mt-1 text-xs text-slate-400">
                  Add the service details, scope, media, and documentation requirements.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setError('');
                }}
                disabled={saving || uploading}
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-white/10 disabled:opacity-50"
                aria-label="Close form"
              >
                <X size={20} />
              </button>

            </div>

            <form
              onSubmit={handleSaveService}
              className="space-y-6 p-6"
            >

              {/* SERVICE TITLE */}
              <section>
                <label className="mb-2 block text-xs font-semibold text-slate-200">
                  Service Title *
                </label>

                <input
                  required
                  minLength={3}
                  maxLength={140}
                  list="pece-service-suggestions"
                  value={form.title}
                  onChange={(event) =>
                    updateField('title', event.target.value)
                  }
                  placeholder="e.g. Sign & Seal for FDAS"
                  className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-400/20 bg-[#071a2f] text-slate-100 placeholder:text-slate-500"
                />

                <datalist id="pece-service-suggestions">
                  {starterServices.map((title) => (
                    <option value={title} key={title} />
                  ))}
                </datalist>

                <p className="mt-1 text-[10px] text-slate-400">
                  You may select a suggested category or enter a new service title.
                </p>
              </section>

              {/* MEDIA UPLOAD */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-200">
                    Service Image or Animated Video
                  </label>

                  <span className="text-[10px] text-slate-400">
                    Image: 10 MB · Video: 50 MB max
                  </span>
                </div>

                {form.media && (
                  <div className="mb-4 overflow-hidden rounded-xl border border-white/10 bg-[#10243d]">

                    {form.media.resourceType === 'video' ? (
                      <video
                        src={form.media.url}
                        controls
                        playsInline
                        className="max-h-72 w-full bg-black object-contain"
                      />
                    ) : (
                      <img
                        src={form.media.url}
                        alt={form.altText || form.title}
                        className="max-h-72 w-full object-contain"
                      />
                    )}

                    <div className="flex items-center justify-between border-t border-white/10 bg-[#0b1b31] p-3">
                      <span className="text-xs font-semibold text-emerald-300">
                        Media uploaded
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          updateField('media', null);
                          updateField('altText', '');
                        }}
                        className="text-xs font-semibold text-red-300 hover:text-red-200"
                      >
                        Remove from service
                      </button>
                    </div>
                  </div>
                )}

                <label
                  className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-[#10243d] px-5 py-8 text-center transition hover:border-blue-400 hover:bg-blue-500/10 ${
                    uploading ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  {uploading ? (
                    <LoaderCircle
                      size={30}
                      className="animate-spin text-blue-300"
                    />
                  ) : (
                    <ImagePlus
                      size={30}
                      className="text-blue-300"
                    />
                  )}

                  <strong className="text-sm text-slate-200">
                    {uploading ? 'Uploading media...' : 'Upload Image or Video'}
                  </strong>

                  <span className="text-xs text-slate-400">
                    JPG, PNG, WEBP, GIF, MP4, WEBM
                  </span>

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                    disabled={uploading || saving}
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];

                      if (file) {
                        void handleMediaUpload(file);
                      }

                      event.currentTarget.value = '';
                    }}
                  />
                </label>

                <div className="mt-4">
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Media Alt Text
                  </label>

                  <input
                    value={form.altText}
                    onChange={(event) =>
                      updateField('altText', event.target.value)
                    }
                    maxLength={200}
                    placeholder="Describe the image for accessibility"
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 bg-[#071a2f] text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              </section>

              {/* DESCRIPTION */}
              <section>
                <label className="mb-2 block text-xs font-semibold text-slate-200">
                  Service Description *
                </label>

                <textarea
                  required={form.status === 'published'}
                  minLength={form.status === 'published' ? 10 : undefined}
                  maxLength={5000}
                  rows={5}
                  value={form.description}
                  onChange={(event) =>
                    updateField('description', event.target.value)
                  }
                  placeholder="Provide a concise technical description of this engineering service..."
                  className="w-full resize-y rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-400/20 bg-[#071a2f] text-slate-100 placeholder:text-slate-500"
                />
              </section>

              {/* SCOPE OF AVAILABLE SERVICES */}
              <section className="rounded-xl border border-white/10 p-5">
                <div className="mb-3">
                  <h3 className="text-sm font-bold text-white">
                    Scope of Available Services
                  </h3>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Add one scope item per line. These items appear on the individual public service page.
                  </p>
                </div>

                <textarea
                  rows={6}
                  maxLength={9000}
                  value={form.scopeText}
                  onChange={(event) => updateField('scopeText', event.target.value)}
                  placeholder={'Engineering design and plan preparation\nTechnical evaluation and review\nPreparation of applicable engineering documents'}
                  className="w-full resize-y rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 bg-[#071a2f] text-slate-100 placeholder:text-slate-500"
                />
                <p className="mt-2 text-[10px] text-slate-400">
                  Maximum 30 scope items, up to 300 characters each. Only add services that PECE actually offers.
                </p>
              </section>

              {/* PROJECT MATCHING KEYWORDS */}
              <section className="rounded-xl border border-blue-400/20 bg-blue-500/5 p-5">
                <div className="mb-3">
                  <h3 className="text-sm font-bold text-white">
                    Completed Project Matching Keywords
                  </h3>
                  <p className="mt-1 text-[10px] leading-5 text-slate-400">
                    Add one keyword or category per line. Public projects with a matching Category or Tag can appear on this service page, provided the project is published and approved for public display.
                  </p>
                </div>
                <textarea
                  rows={4}
                  maxLength={3000}
                  value={form.projectKeywordsText}
                  onChange={(event) => updateField('projectKeywordsText', event.target.value)}
                  placeholder={'FDAS\nFire Alarm\nFire Detection'}
                  className="w-full resize-y rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 text-slate-100 placeholder:text-slate-500 bg-[#071a2f]"
                />
                <p className="mt-2 text-[10px] text-slate-400">
                  These keywords are matched against the Category and Tags fields in your project records. Do not enter client names or confidential project details.
                </p>
              </section>

              {/* RELATED DOCUMENTATIONS */}
              <section className="rounded-xl border border-white/10 p-5">

                <div className="mb-3 flex items-center gap-2">
                  <FileCheck size={19} className="text-blue-300" />

                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Documentation Requirements
                    </h3>

                    <p className="mt-1 text-[10px] text-slate-400">
                      Add one required or applicable document per line. You can add, edit, or remove entries.
                    </p>
                  </div>
                </div>

                <div className="mb-4 flex flex-wrap gap-2">
                  {starterDocumentations.map((document) => (
                    <button
                      type="button"
                      key={document}
                      onClick={() => {
                        const current = form.documentsText
                          .split('\n')
                          .map((item) => item.trim())
                          .filter(Boolean);

                        if (!current.includes(document)) {
                          updateField(
                            'documentsText',
                            [...current, document].join('\n')
                          );
                        }
                      }}
                      className="rounded-full border border-blue-400/25 bg-blue-500/10 px-3 py-1.5 text-[10px] font-semibold text-blue-300 transition hover:bg-blue-400/15"
                    >
                      <Plus size={10} className="mr-1 inline" />
                      {document}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={8}
                  maxLength={6000}
                  value={form.documentsText}
                  onChange={(event) =>
                    updateField('documentsText', event.target.value)
                  }
                  placeholder={'Electronic Plans\nElectronics Permit\nTechnical Specifications'}
                  className="w-full resize-y rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 bg-[#071a2f] text-slate-100 placeholder:text-slate-500"
                />

                <p className="mt-2 text-[10px] text-slate-400">
                  Maximum 30 documentations per service. Duplicate entries are automatically removed.
                </p>
              </section>

              {/* PUBLISHING SETTINGS */}
              <section className="grid gap-4 rounded-xl border border-white/10 p-5 sm:grid-cols-2">

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Publication Status
                  </label>

                  <select
                    value={form.status}
                    onChange={(event) =>
                      updateField(
                        'status',
                        event.target.value as ServiceStatus
                      )
                    }
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 text-slate-100 placeholder:text-slate-500 bg-[#071a2f]"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>

                  <p className="mt-1 text-[10px] text-slate-400">
                    Only published services appear on the website.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Display Order
                  </label>

                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={form.sortOrder}
                    onChange={(event) =>
                      updateField(
                        'sortOrder',
                        Number(event.target.value)
                      )
                    }
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 bg-[#071a2f] text-slate-100 placeholder:text-slate-500"
                  />

                  <p className="mt-1 text-[10px] text-slate-400">
                    Lower numbers appear first.
                  </p>
                </div>

              </section>

              {/* PUBLISH REQUIREMENTS */}
              {form.status === 'published' && (
                <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 p-4">
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      size={18}
                      className="mt-0.5 shrink-0 text-amber-300"
                    />

                    <p className="text-xs leading-5 text-amber-200">
                      Publishing requires an uploaded image or video
                      and a description of at least 10 characters. Scope, documents, and project keywords are optional.
                      Verify that the media is approved for public display.
                    </p>
                  </div>
                </div>
              )}

              {/* MODAL ERROR */}
              {error && (
                <div className="rounded-lg border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}

              {success && (
                <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
                  {success}
                </div>
              )}

              {/* FORM ACTIONS */}
              <div className="flex flex-col-reverse justify-end gap-3 border-t border-white/10 pt-5 sm:flex-row">

                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setError('');
                    setSuccess('');
                  }}
                  disabled={saving || uploading}
                  className="rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-3 text-sm font-bold text-white transition hover:from-blue-500 hover:to-blue-400 disabled:opacity-50"
                >
                  {saving ? (
                    <LoaderCircle size={17} className="animate-spin" />
                  ) : (
                    <Plus size={17} />
                  )}

                  {saving
                    ? 'Saving Service...'
                    : editingService
                      ? 'Save Changes'
                      : 'Create Service'}
                </button>

              </div>

            </form>
          </div>
        </div>
      )}

    </main>
  );
}