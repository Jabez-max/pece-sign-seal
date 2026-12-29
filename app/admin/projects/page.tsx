'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ChangeEvent, FormEvent } from 'react';

import {
  Plus,
  Search,
  RefreshCw,
  FolderKanban,
  Eye,
  Pencil,
  Trash2,
  X,
  LoaderCircle,
  Image as ImageIcon,
  CheckCircle,
  Clock,
} from 'lucide-react';

type ProjectStatus = 'draft' | 'published' | 'archived';

interface ProjectImage {
  url: string;
  publicId: string;
  altText: string;
  caption: string;
}

interface ProjectRecord {
  id: string;
  projectNumber: string;
  title: string;
  category: string;
  summary: string;
  description: string;
  scopeOfWork: string;
  clientName: string;
  publicClientName: string;
  clientNameApproved: boolean;
  projectLocation: string;
  publicLocation: string;
  completionDate: string | null;
  coverImage: ProjectImage | null;
  gallery: ProjectImage[];
  tags: string[];
  isFeatured: boolean;
  approvedForPublicDisplay: boolean;
  status: ProjectStatus;
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface ProjectStats {
  total: number;
  draft: number;
  published: number;
  archived: number;
  approved: number;
}

interface ProjectFormState {
  title: string;
  category: string;
  summary: string;
  description: string;
  scopeOfWork: string;
  clientName: string;
  publicClientName: string;
  clientNameApproved: boolean;
  projectLocation: string;
  publicLocation: string;
  completionDate: string;
  coverImageUrl: string;
  coverImageAlt: string;
  coverImagePublicId: string;
  galleryImages: ProjectImage[];
  tags: string;
  isFeatured: boolean;
  approvedForPublicDisplay: boolean;
  status: ProjectStatus;
  sortOrder: number;
}

const emptyStats: ProjectStats = {
  total: 0,
  draft: 0,
  published: 0,
  archived: 0,
  approved: 0,
};

function blankProjectForm(): ProjectFormState {
  return {
    title: '',
    category: '',
    summary: '',
    description: '',
    scopeOfWork: '',
    clientName: '',
    publicClientName: '',
    clientNameApproved: false,
    projectLocation: '',
    publicLocation: '',
    completionDate: '',
    coverImageUrl: '',
    coverImagePublicId: '',
    coverImageAlt: '',
    galleryImages: [],
    tags: '',
    isFeatured: false,
    approvedForPublicDisplay: false,
    status: 'draft',
    sortOrder: 0,
  };
}

function formatDate(value: string | null) {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function statusStyle(status: ProjectStatus) {
  switch (status) {
    case 'draft':
      return 'bg-amber-400/10 text-amber-300 ring-1 ring-inset ring-amber-400/20';
    case 'published':
      return 'bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/20';
    case 'archived':
      return 'bg-slate-500/15 text-slate-300 ring-1 ring-inset ring-slate-400/20';
  }
}

function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase ${statusStyle(status)}`}
    >
      {status}
    </span>
  );
}

function isSecureUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function AdminProjectsPage() {
  const router = useRouter();

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [stats, setStats] = useState<ProjectStats>(emptyStats);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [galleryUploadProgress, setGalleryUploadProgress] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] =
    useState<ProjectRecord | null>(null);

  const [form, setForm] = useState<ProjectFormState>(
    blankProjectForm
  );

  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // =====================================================
  // LOAD PROJECTS
  // =====================================================

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadProjects() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '10',
          status,
        });

        if (search.trim()) {
          params.set('search', search.trim());
        }

        const response = await fetch(
          `/api/admin/projects?${params.toString()}`,
          {
            method: 'GET',
            cache: 'no-store',
            credentials: 'include',
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!active) return;

        if (response.status === 401) {
          router.replace('/admin/login');
          return;
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || 'Unable to load projects.'
          );
        }

        setProjects(result.projects ?? []);
        setStats(result.stats ?? emptyStats);
        setTotalPages(result.pagination?.totalPages ?? 1);
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load projects.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProjects();

    return () => {
      active = false;
      controller.abort();
    };
  }, [router, page, status, search, refreshKey]);

  // =====================================================
  // UPDATE FORM FIELD
  // =====================================================

  function updateField<K extends keyof ProjectFormState>(
    field: K,
    value: ProjectFormState[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // =====================================================
  // OPEN CREATE FORM
  // =====================================================

  function openCreateForm() {
    setEditingProject(null);
    setForm(blankProjectForm());
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // =====================================================
  // OPEN EDIT FORM
  // =====================================================

  function openEditForm(project: ProjectRecord) {
    setEditingProject(project);

    setForm({
      title: project.title,
      category: project.category,
      summary: project.summary,
      description: project.description,
      scopeOfWork: project.scopeOfWork ?? '',
      clientName: project.clientName ?? '',
      publicClientName: project.publicClientName ?? '',
      clientNameApproved: project.clientNameApproved,
      projectLocation: project.projectLocation ?? '',
      publicLocation: project.publicLocation ?? '',
      completionDate: project.completionDate ?? '',

      coverImageUrl: project.coverImage?.url ?? '',
      coverImagePublicId: project.coverImage?.publicId ?? '',
      coverImageAlt: project.coverImage?.altText ?? '',

      galleryImages: (project.gallery ?? []).map((image) => ({
        url: image.url,
        publicId: image.publicId ?? '',
        altText: image.altText ?? '',
        caption: image.caption ?? '',
      })),

      tags: (project.tags ?? []).join(', '),
      isFeatured: project.isFeatured,
      approvedForPublicDisplay:
        project.approvedForPublicDisplay,
      status: project.status,
      sortOrder: project.sortOrder ?? 0,
    });

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // =====================================================
  // UPLOAD IMAGE TO CLOUDINARY
  // =====================================================

  async function uploadImageFile(file: File): Promise<ProjectImage> {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    const maxSize = 5 * 1024 * 1024;

    if (!allowedTypes.includes(file.type.toLowerCase())) {
      throw new Error(
        'Only JPG, PNG, and WEBP images are allowed.'
      );
    }

    if (file.size === 0 || file.size > maxSize) {
      throw new Error(
        'Each image must be no larger than 5 MB.'
      );
    }

    const uploadData = new FormData();
    uploadData.append('file', file);

    const response = await fetch(
      '/api/admin/projects/upload',
      {
        method: 'POST',
        credentials: 'include',
        body: uploadData,
      }
    );

    const result = await response.json().catch(() => ({}));

    if (response.status === 401) {
      router.replace('/admin/login');

      throw new Error(
        'Your admin session has expired. Please sign in again.'
      );
    }

    if (
      !response.ok ||
      !result.success ||
      !result.image?.url ||
      !result.image?.publicId
    ) {
      throw new Error(
        result.message ||
        result.error ||
        'Image upload failed.'
      );
    }

    return {
      url: result.image.url as string,
      publicId: result.image.publicId as string,
      altText: file.name
        .replace(/\.[^.]+$/, '')
        .slice(0, 180),
      caption: '',
    };
  }

  // =====================================================
  // UPLOAD COVER IMAGE
  // =====================================================

  async function handleCoverImageUpload(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    setUploadingCover(true);
    setError('');
    setSuccess('');

    try {
      const uploadedImage = await uploadImageFile(file);

      setForm((current) => ({
        ...current,
        coverImageUrl: uploadedImage.url,
        coverImagePublicId: uploadedImage.publicId,
        coverImageAlt:
          current.coverImageAlt || uploadedImage.altText,
      }));

      setSuccess(
        'Cover image uploaded to Cloudinary. Save the project to keep the image linked to this project.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to upload cover image.'
      );
    } finally {
      setUploadingCover(false);
    }
  }

  // =====================================================
  // UPLOAD MULTIPLE GALLERY IMAGES
  // =====================================================

  async function handleGalleryImageUpload(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (files.length === 0) return;

    const currentGalleryCount = form.galleryImages.length;
    const maxGalleryImages = 12;

    if (currentGalleryCount + files.length > maxGalleryImages) {
      setError(
        `You can add up to ${maxGalleryImages} gallery images per project.`
      );
      return;
    }

    setUploadingGallery(true);
    setError('');
    setSuccess('');

    let uploadedCount = 0;

    try {
      for (const file of files) {
        setGalleryUploadProgress(
          `Uploading ${uploadedCount + 1} of ${files.length}: ${file.name}`
        );

        const uploadedImage = await uploadImageFile(file);

        setForm((current) => ({
          ...current,
          galleryImages: [
            ...current.galleryImages,
            uploadedImage,
          ],
        }));

        uploadedCount += 1;
      }

      setSuccess(
        `${uploadedCount} gallery image${uploadedCount === 1 ? '' : 's'} uploaded to Cloudinary. Save the project to keep them linked.`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to upload gallery images.';

      setError(
        `${message}${
          uploadedCount > 0
            ? ` ${uploadedCount} image(s) uploaded successfully and are still attached to this form.`
            : ''
        }`
      );
    } finally {
      setUploadingGallery(false);
      setGalleryUploadProgress('');
    }
  }

  // =====================================================
  // REMOVE COVER IMAGE FROM FORM
  // =====================================================

  function removeCoverImage() {
    setForm((current) => ({
      ...current,
      coverImageUrl: '',
      coverImagePublicId: '',
      coverImageAlt: '',
    }));
  }

  // =====================================================
  // REMOVE GALLERY IMAGE FROM FORM
  // =====================================================

  function removeGalleryImage(indexToRemove: number) {
    setForm((current) => ({
      ...current,
      galleryImages: current.galleryImages.filter(
        (_, index) => index !== indexToRemove
      ),
    }));
  }

  // =====================================================
  // REFRESH PROJECTS
  // =====================================================

  function refreshProjects() {
    setRefreshing(true);
    setRefreshKey((current) => current + 1);
    setSuccess('');

    window.setTimeout(() => {
      setRefreshing(false);
    }, 500);
  }

  // =====================================================
  // SAVE PROJECT
  // =====================================================

  async function handleSaveProject(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (uploadingCover || uploadingGallery) {
      setError(
        'Please wait for image uploads to finish before saving the project.'
      );
      return;
    }

    setError('');
    setSuccess('');

    if (
      form.status === 'published' &&
      !form.approvedForPublicDisplay
    ) {
      setError(
        'Approve the project for public display before publishing.'
      );
      return;
    }

    if (
      form.clientNameApproved &&
      !form.publicClientName.trim()
    ) {
      setError(
        'Provide the approved public client name or disable public client name display.'
      );
      return;
    }

    if (
      form.coverImageUrl.trim() &&
      !isSecureUrl(form.coverImageUrl.trim())
    ) {
      setError(
        'Cover image must use a valid HTTPS image URL.'
      );
      return;
    }

    const invalidGalleryImage = form.galleryImages.find(
      (image) => !isSecureUrl(image.url)
    );

    if (invalidGalleryImage) {
      setError(
        'Every gallery image must use a valid HTTPS URL.'
      );
      return;
    }

    const coverImage: ProjectImage | null =
      form.coverImageUrl.trim()
        ? {
            url: form.coverImageUrl.trim(),
            publicId: form.coverImagePublicId,
            altText:
              form.coverImageAlt.trim() || form.title,
            caption: form.title,
          }
        : null;

    const gallery: ProjectImage[] =
      form.galleryImages.map((image, index) => ({
        ...image,
        altText:
          image.altText.trim() ||
          `${form.title} image ${index + 1}`,
        caption: image.caption || '',
      }));

    const payload = {
      title: form.title.trim(),
      category: form.category.trim(),
      summary: form.summary.trim(),
      description: form.description.trim(),
      scopeOfWork: form.scopeOfWork.trim(),
      clientName: form.clientName.trim(),
      publicClientName: form.publicClientName.trim(),
      clientNameApproved: form.clientNameApproved,
      projectLocation: form.projectLocation.trim(),
      publicLocation: form.publicLocation.trim(),
      completionDate: form.completionDate || null,
      coverImage,
      gallery,
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      isFeatured: form.isFeatured,
      approvedForPublicDisplay:
        form.approvedForPublicDisplay,
      status: form.status,
      sortOrder: Number(form.sortOrder),
    };

    setSaving(true);

    try {
      const isEditing = Boolean(editingProject);

      const response = await fetch('/api/admin/projects', {
        method: isEditing ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          isEditing
            ? { id: editingProject!.id, ...payload }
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
          result.error || 'Unable to save project.'
        );
      }

      setShowForm(false);
      setEditingProject(null);
      setForm(blankProjectForm());

      setSuccess(
        isEditing
          ? 'Project updated successfully.'
          : `Project ${result.project.projectNumber} created successfully.`
      );

      setPage(1);
      setStatus('all');
      setSearch('');
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save project.'
      );
    } finally {
      setSaving(false);
    }
  }

  // =====================================================
  // DELETE PROJECT
  // =====================================================

  async function handleDeleteProject(project: ProjectRecord) {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${project.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeleting(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/admin/projects?id=${encodeURIComponent(project.id)}`,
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
        throw new Error(
          result.error || 'Unable to delete project.'
        );
      }

      setSuccess('Project deleted successfully.');
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete project.'
      );
    } finally {
      setDeleting(false);
    }
  }

  // =====================================================
  // STATISTIC CARDS
  // =====================================================

  const statisticCards = [
    {
      title: 'Total Projects',
      value: stats.total,
      icon: FolderKanban,
      color: 'text-blue-400',
      background: 'bg-blue-500/10',
    },
    {
      title: 'Draft Projects',
      value: stats.draft,
      icon: Clock,
      color: 'text-amber-300',
      background: 'bg-amber-400/10',
    },
    {
      title: 'Published',
      value: stats.published,
      icon: CheckCircle,
      color: 'text-emerald-300',
      background: 'bg-emerald-400/10',
    },
    {
      title: 'Approved',
      value: stats.approved,
      icon: Eye,
      color: 'text-indigo-300',
      background: 'bg-indigo-400/10',
    },
  ];

  // =====================================================
  // PAGE UI
  // =====================================================

  return (
    <main className="min-h-screen bg-[#07111f] text-slate-100">

      {/* HEADER */}
      <header className="border-b border-[#263a52] bg-[#0a1728]">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h1 className="text-2xl font-bold text-white">
              Projects Management
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              Create, organize, and manage completed engineering projects.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={refreshProjects}
              disabled={refreshing || loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#304761] bg-[#0d1d31] px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-blue-400/50 hover:bg-[#14263b] disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'animate-spin' : ''}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-sky-400"
            >
              <Plus size={17} />
              Add New Project
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-7 px-5 py-8 sm:px-8">

        {/* NOTICES */}
        {error && !showForm && (
          <div className="rounded-lg border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300">
            {success}
          </div>
        )}

        {/* STATISTICS */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statisticCards.map((card) => {
            const Icon = card.icon;

            return (
              <article
                key={card.title}
                className="rounded-xl border border-[#263a52] bg-[#0d1d31] p-5 shadow-[0_12px_35px_rgba(0,0,0,0.18)]"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">
                      {card.title}
                    </p>

                    <h2 className="mt-3 text-3xl font-bold text-white tabular-nums">
                      {card.value}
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

        {/* SEARCH AND FILTER */}
        <section className="rounded-xl border border-[#263a52] bg-[#0d1d31] p-5 shadow-[0_12px_35px_rgba(0,0,0,0.18)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-white">
                Project Records
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Search by project number, title, or category.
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
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search projects..."
                  className="w-full rounded-lg border border-[#304761] bg-[#081526] py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
              >
                <option className="bg-[#0d1d31] text-white" value="all">All Statuses</option>
                <option className="bg-[#0d1d31] text-white" value="draft">Draft</option>
                <option className="bg-[#0d1d31] text-white" value="published">Published</option>
                <option className="bg-[#0d1d31] text-white" value="archived">Archived</option>
              </select>
            </div>
          </div>
        </section>

        {/* PROJECT TABLE */}
        <section className="overflow-hidden rounded-xl border border-[#263a52] bg-[#0d1d31] shadow-[0_12px_35px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between border-b border-[#263a52] px-5 py-4">
            <div>
              <h2 className="font-bold text-white">
                All Projects
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Manage your project portfolio records.
              </p>
            </div>

            <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
              {stats.total} records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left">
              <thead className="bg-[#0a192b]">
                <tr className="border-b border-[#263a52] bg-[#0a192b] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-4">Project</th>
                  <th className="px-5 py-4">Category</th>
                  <th className="px-5 py-4">Location</th>
                  <th className="px-5 py-4">Completion Date</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Public Approval</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#1d3047]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <LoaderCircle
                        size={28}
                        className="mx-auto animate-spin text-blue-400"
                      />

                      <p className="mt-3 text-sm text-slate-400">
                        Loading project records...
                      </p>
                    </td>
                  </tr>
                ) : projects.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <FolderKanban
                        size={36}
                        className="mx-auto text-slate-400"
                      />

                      <p className="mt-3 font-semibold text-slate-200">
                        No projects found.
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Add your first project to begin building the portfolio.
                      </p>
                    </td>
                  </tr>
                ) : (
                  projects.map((project) => (
                    <tr
                      key={project.id}
                      className="transition hover:bg-[#0a192b]"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          {project.coverImage?.url ? (
                            <img
                              src={project.coverImage.url}
                              alt={
                                project.coverImage.altText ||
                                project.title
                              }
                              className="h-12 w-14 rounded-lg border border-[#263a52] object-cover"
                            />
                          ) : (
                            <div className="grid h-12 w-14 place-items-center rounded-lg border border-[#263a52] bg-[#14263b] text-slate-400">
                              <ImageIcon size={20} />
                            </div>
                          )}

                          <div>
                            <strong className="block max-w-[220px] truncate text-sm text-slate-100">
                              {project.title}
                            </strong>

                            <span className="mt-1 block text-[10px] font-semibold text-blue-400">
                              {project.projectNumber}
                            </span>

                            {project.isFeatured && (
                              <span className="mt-1 inline-block text-[9px] font-bold text-amber-300">
                                FEATURED
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-400">
                        {project.category}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-400">
                        {project.projectLocation || '—'}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-400">
                        {formatDate(project.completionDate)}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={project.status} />
                      </td>

                      <td className="px-5 py-4">
                        {project.approvedForPublicDisplay ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                            <CheckCircle size={14} />
                            Approved
                          </span>
                        ) : (
                          <span className="text-xs text-amber-300">
                            Awaiting approval
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(project)}
                            title="Edit Project"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-[#304761] bg-[#081526] text-slate-300 transition hover:border-blue-400/60 hover:bg-blue-500/10 hover:text-blue-300"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteProject(project)
                            }
                            disabled={deleting}
                            title="Delete Project"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-red-400/20 bg-[#081526] text-red-300 transition hover:border-red-400/50 hover:bg-red-400/10 disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          <div className="flex flex-col gap-3 border-t border-[#263a52] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">
              Page {page} of {Math.max(1, totalPages)}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() =>
                  setPage((current) => current - 1)
                }
                className="rounded-lg border border-[#304761] bg-[#081526] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-[#172b42] disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() =>
                  setPage((current) => current + 1)
                }
                className="rounded-lg border border-[#304761] bg-[#081526] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-[#172b42] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* CREATE / EDIT PROJECT MODAL */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-3 backdrop-blur-sm">
          <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#2a405a] bg-[#0c1b2e] text-slate-100 shadow-2xl">

            {/* MODAL HEADER */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#263a52] bg-[#0a1728] px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400">
                  PECE Project Portfolio
                </p>

                <h2 className="mt-1 text-lg font-bold text-white">
                  {editingProject ? 'Edit Project' : 'Add New Project'}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={
                  saving || uploadingCover || uploadingGallery
                }
                className="grid h-9 w-9 place-items-center rounded-full border border-[#304761] text-slate-300 transition hover:bg-[#172b42]"
                aria-label="Close project form"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSaveProject}
              className="space-y-6 p-6"
            >

              {/* BASIC INFORMATION */}
              <section>
                <h3 className="mb-4 font-bold text-white">
                  Basic Project Information
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Project Title *
                    </label>

                    <input
                      required
                      minLength={3}
                      maxLength={160}
                      value={form.title}
                      onChange={(event) =>
                        updateField('title', event.target.value)
                      }
                      placeholder="Enter project title"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition [color-scheme:dark] focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Project Category *
                    </label>

                    <input
                      required
                      value={form.category}
                      onChange={(event) =>
                        updateField('category', event.target.value)
                      }
                      placeholder="e.g. Electronics Engineering"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Completion Date
                    </label>

                    <input
                      type="date"
                      value={form.completionDate}
                      onChange={(event) =>
                        updateField(
                          'completionDate',
                          event.target.value
                        )
                      }
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Short Summary *
                    </label>

                    <textarea
                      required
                      minLength={10}
                      maxLength={300}
                      rows={2}
                      value={form.summary}
                      onChange={(event) =>
                        updateField('summary', event.target.value)
                      }
                      placeholder="Brief introduction to the project"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Full Project Description *
                    </label>

                    <textarea
                      required
                      minLength={10}
                      maxLength={5000}
                      rows={5}
                      value={form.description}
                      onChange={(event) =>
                        updateField(
                          'description',
                          event.target.value
                        )
                      }
                      placeholder="Describe the project, objectives, and results..."
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm leading-6 text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Scope of Work
                    </label>

                    <textarea
                      rows={3}
                      maxLength={4000}
                      value={form.scopeOfWork}
                      onChange={(event) =>
                        updateField(
                          'scopeOfWork',
                          event.target.value
                        )
                      }
                      placeholder="Describe the work completed..."
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>
              </section>

              <div className="border-t border-[#263a52]" />

              {/* CLIENT AND LOCATION */}
              <section>
                <h3 className="mb-4 font-bold text-white">
                  Client and Location Information
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Internal Client Name
                    </label>

                    <input
                      value={form.clientName}
                      onChange={(event) =>
                        updateField(
                          'clientName',
                          event.target.value
                        )
                      }
                      placeholder="Internal client record"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Public Client Name
                    </label>

                    <input
                      value={form.publicClientName}
                      onChange={(event) =>
                        updateField(
                          'publicClientName',
                          event.target.value
                        )
                      }
                      placeholder="Only when client has authorized display"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Internal Project Location
                    </label>

                    <input
                      value={form.projectLocation}
                      onChange={(event) =>
                        updateField(
                          'projectLocation',
                          event.target.value
                        )
                      }
                      placeholder="Full project location"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Public Location
                    </label>

                    <input
                      value={form.publicLocation}
                      onChange={(event) =>
                        updateField(
                          'publicLocation',
                          event.target.value
                        )
                      }
                      placeholder="e.g. Pasay City, Philippines"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                <div className="mt-4 space-y-3 rounded-xl border border-amber-400/25 bg-amber-400/10 p-4">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={form.clientNameApproved}
                      onChange={(event) =>
                        updateField(
                          'clientNameApproved',
                          event.target.checked
                        )
                      }
                      className="mt-1 h-4 w-4 accent-blue-600"
                    />

                    <span className="text-xs leading-5 text-slate-300">
                      Client name is authorized for public display.
                      I have confirmed the required permission.
                    </span>
                  </label>

                  <p className="text-[10px] leading-5 text-amber-200">
                    Keep this unchecked unless the client has explicitly
                    authorized public use of their name.
                  </p>
                </div>
              </section>

              <div className="border-t border-[#263a52]" />

              {/* PROJECT IMAGES */}
              <section>
                <h3 className="mb-2 font-bold text-white">
                  Project Images
                </h3>

                <p className="mb-4 text-xs leading-5 text-slate-400">
                  Upload JPG, PNG, or WEBP images directly to Cloudinary.
                  Maximum file size is 5 MB per image. Project images are
                  stored as public image assets, so upload only photos
                  approved for public use.
                </p>

                <div className="space-y-6">

                  {/* COVER IMAGE UPLOAD */}
                  <div className="rounded-xl border border-[#263a52] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-200">
                          Cover Image
                        </label>

                        <p className="mt-1 text-[10px] text-slate-400">
                          Main image shown for this project.
                        </p>
                      </div>

                      <label
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:from-blue-500 hover:to-sky-400 ${
                          uploadingCover || saving
                            ? 'pointer-events-none opacity-50'
                            : ''
                        }`}
                      >
                        {uploadingCover ? (
                          <LoaderCircle
                            size={15}
                            className="animate-spin"
                          />
                        ) : (
                          <ImageIcon size={15} />
                        )}

                        {uploadingCover
                          ? 'Uploading...'
                          : 'Choose Cover Image'}

                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={handleCoverImageUpload}
                          disabled={uploadingCover || saving}
                        />
                      </label>
                    </div>

                    {form.coverImageUrl &&
                    isSecureUrl(form.coverImageUrl) ? (
                      <div className="relative max-w-xl overflow-hidden rounded-lg border border-[#263a52] bg-[#081526]">
                        <img
                          src={form.coverImageUrl}
                          alt={
                            form.coverImageAlt ||
                            'Project cover preview'
                          }
                          className="h-52 w-full object-contain"
                        />

                        <div className="flex items-center justify-between gap-3 border-t border-[#263a52] bg-[#0a192b] px-3 py-2">
                          <span className="truncate text-[10px] text-slate-400">
                            {form.coverImagePublicId ||
                              'Existing image URL'}
                          </span>

                          <button
                            type="button"
                            onClick={removeCoverImage}
                            disabled={uploadingCover || saving}
                            className="shrink-0 rounded-md px-3 py-1.5 text-[10px] font-semibold text-red-300 hover:bg-red-400/10 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid min-h-32 place-items-center rounded-lg border border-dashed border-[#3a506b] bg-[#091728] text-center">
                        <div>
                          <ImageIcon
                            size={25}
                            className="mx-auto text-slate-400"
                          />

                          <p className="mt-2 text-xs text-slate-400">
                            No cover image selected.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="mt-4">
                      <label className="mb-2 block text-xs font-semibold text-slate-300">
                        Cover Image Alternative Text
                      </label>

                      <input
                        value={form.coverImageAlt}
                        onChange={(event) =>
                          updateField(
                            'coverImageAlt',
                            event.target.value
                          )
                        }
                        placeholder="Describe the cover image"
                        maxLength={200}
                        className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                  </div>

                  {/* GALLERY IMAGE UPLOAD */}
                  <div className="rounded-xl border border-[#263a52] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-200">
                          Gallery Images ({form.galleryImages.length}/12)
                        </label>

                        <p className="mt-1 text-[10px] text-slate-400">
                          You can select multiple images. Maximum 12
                          gallery images per project.
                        </p>
                      </div>

                      <label
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-blue-400/30 bg-blue-500/10 px-4 py-2.5 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/15 ${
                          uploadingGallery ||
                          saving ||
                          form.galleryImages.length >= 12
                            ? 'pointer-events-none opacity-50'
                            : ''
                        }`}
                      >
                        {uploadingGallery ? (
                          <LoaderCircle
                            size={15}
                            className="animate-spin"
                          />
                        ) : (
                          <Plus size={15} />
                        )}

                        {uploadingGallery
                          ? 'Uploading...'
                          : 'Add Gallery Images'}

                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          className="sr-only"
                          onChange={handleGalleryImageUpload}
                          disabled={
                            uploadingGallery ||
                            saving ||
                            form.galleryImages.length >= 12
                          }
                        />
                      </label>
                    </div>

                    {uploadingGallery && galleryUploadProgress && (
                      <p className="mb-3 rounded-lg border border-blue-400/20 bg-blue-500/10 px-3 py-2 text-xs text-blue-200">
                        {galleryUploadProgress}
                      </p>
                    )}

                    {form.galleryImages.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {form.galleryImages.map((image, index) => (
                          <div
                            key={`${image.publicId || image.url}-${index}`}
                            className="overflow-hidden rounded-lg border border-[#263a52] bg-[#0a192b]"
                          >
                            <img
                              src={image.url}
                              alt={
                                image.altText ||
                                `Gallery image ${index + 1}`
                              }
                              className="h-36 w-full bg-[#0a192b] object-cover"
                            />

                            <div className="space-y-2 p-3">
                              <p
                                className="truncate text-[10px] text-slate-400"
                                title={image.publicId}
                              >
                                {image.publicId || 'External image'}
                              </p>

                              <input
                                value={image.altText}
                                onChange={(event) => {
                                  const value = event.target.value;

                                  setForm((current) => ({
                                    ...current,
                                    galleryImages:
                                      current.galleryImages.map(
                                        (item, itemIndex) =>
                                          itemIndex === index
                                            ? {
                                                ...item,
                                                altText: value,
                                              }
                                            : item
                                      ),
                                  }));
                                }}
                                placeholder={`Alternative text for image ${index + 1}`}
                                maxLength={200}
                                className="w-full rounded-md border border-[#304761] bg-[#081526] px-2.5 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                              />

                              <button
                                type="button"
                                onClick={() =>
                                  removeGalleryImage(index)
                                }
                                disabled={uploadingGallery || saving}
                                className="w-full rounded-md border border-red-400/20 px-3 py-2 text-[10px] font-semibold text-red-300 hover:bg-red-400/10 disabled:opacity-50"
                              >
                                <span className="inline-flex items-center justify-center gap-1">
                                  <Trash2 size={12} />
                                  Remove from project
                                </span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="grid min-h-28 place-items-center rounded-lg border border-dashed border-[#3a506b] bg-[#091728] text-center">
                        <div>
                          <ImageIcon
                            size={24}
                            className="mx-auto text-slate-400"
                          />

                          <p className="mt-2 text-xs text-slate-400">
                            No gallery images uploaded yet.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <div className="border-t border-[#263a52]" />

              {/* TAGS AND DISPLAY SETTINGS */}
              <section>
                <h3 className="mb-4 font-bold text-white">
                  Portfolio Settings
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Project Tags
                    </label>

                    <input
                      value={form.tags}
                      onChange={(event) =>
                        updateField('tags', event.target.value)
                      }
                      placeholder="Engineering, Documentation, Electronics"
                      className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />

                    <p className="mt-1 text-[10px] text-slate-400">
                      Separate tags using commas.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex items-start gap-3 rounded-xl border border-[#263a52] p-4">
                      <input
                        type="checkbox"
                        checked={form.isFeatured}
                        onChange={(event) =>
                          updateField(
                            'isFeatured',
                            event.target.checked
                          )
                        }
                        className="mt-1 h-4 w-4 accent-blue-600"
                      />

                      <span>
                        <strong className="block text-xs text-slate-100">
                          Featured Project
                        </strong>

                        <span className="mt-1 block text-[10px] leading-5 text-slate-400">
                          Mark this project as a featured portfolio item.
                        </span>
                      </span>
                    </label>

                    <label className="flex items-start gap-3 rounded-xl border border-[#263a52] p-4">
                      <input
                        type="checkbox"
                        checked={form.approvedForPublicDisplay}
                        onChange={(event) =>
                          updateField(
                            'approvedForPublicDisplay',
                            event.target.checked
                          )
                        }
                        className="mt-1 h-4 w-4 accent-blue-600"
                      />

                      <span>
                        <strong className="block text-xs text-slate-100">
                          Approved for Public Display
                        </strong>

                        <span className="mt-1 block text-[10px] leading-5 text-slate-400">
                          Confirm that content and images are authorized
                          for public display.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-xs font-semibold text-slate-300">
                        Project Status
                      </label>

                      <select
                        value={form.status}
                        onChange={(event) =>
                          updateField(
                            'status',
                            event.target.value as ProjectStatus
                          )
                        }
                        className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                      >
                        <option className="bg-[#0d1d31] text-white" value="draft">Draft</option>
                        <option className="bg-[#0d1d31] text-white" value="published">Published</option>
                        <option className="bg-[#0d1d31] text-white" value="archived">Archived</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-xs font-semibold text-slate-300">
                        Display Order
                      </label>

                      <input
                        type="number"
                        min="0"
                        max="100000"
                        value={form.sortOrder}
                        onChange={(event) =>
                          updateField(
                            'sortOrder',
                            Number(event.target.value)
                          )
                        }
                        className="w-full rounded-lg border border-[#304761] bg-[#081526] px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>
                  </div>

                  {form.status === 'published' &&
                    !form.approvedForPublicDisplay && (
                      <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 p-3 text-xs text-amber-200">
                        Public approval is required before publishing
                        this project.
                      </p>
                    )}
                </div>
              </section>

              {/* FORM ERROR */}
              {error && (
                <div className="rounded-lg border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              {/* FORM ACTIONS */}
              <div className="flex flex-col-reverse justify-end gap-3 border-t border-[#263a52] pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  disabled={
                    saving || uploadingCover || uploadingGallery
                  }
                  className="rounded-lg border border-[#304761] bg-[#081526] px-5 py-3 text-sm font-semibold text-slate-200 transition hover:bg-[#172b42] disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    saving || uploadingCover || uploadingGallery
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-3 text-sm font-bold text-white transition hover:from-blue-500 hover:to-sky-400 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <LoaderCircle
                        size={17}
                        className="animate-spin"
                      />
                      Saving Project...
                    </>
                  ) : (
                    <>
                      <Plus size={17} />
                      {editingProject
                        ? 'Save Changes'
                        : 'Create Project'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}