'use client';

import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  FolderKanban,
  MapPin,
  CalendarDays,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';

interface ProjectImage {
  url: string;
  altText: string;
  caption: string;
}

interface PublicProject {
  id: string;
  projectNumber: string;
  title: string;
  category: string;
  summary: string;
  publicClientName: string;
  clientNameApproved: boolean;
  publicLocation: string;
  completionDate: string | null;
  coverImage: ProjectImage | null;
  gallery: ProjectImage[];
  tags: string[];
  isFeatured: boolean;
}

function formatDate(value: string | null) {
  if (!value) return '';

  const dateMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (dateMatch) {
    const [, year, month, day] = dateMatch;

    const monthNames = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];

    const monthIndex = Number(month) - 1;

    if (monthNames[monthIndex]) {
      return `${monthNames[monthIndex]} ${Number(day)}, ${year}`;
    }
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('en-PH', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsedDate);
}

function getProjectImages(project: PublicProject): ProjectImage[] {
  const images = [
    ...(project.coverImage ? [project.coverImage] : []),
    ...(project.gallery ?? []),
  ];

  // Prevent duplicate images when the cover is also in the gallery.
  const uniqueImages = new Map<string, ProjectImage>();

  images.forEach((image) => {
    if (image.url) {
      uniqueImages.set(image.url, image);
    }
  });

  return Array.from(uniqueImages.values());
}

export default function PublicProjectsSection() {
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const [selectedProject, setSelectedProject] =
    useState<PublicProject | null>(null);

  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(
    new Set()
  );

  useEffect(() => {
    let active = true;

    const controller = new AbortController();

    async function loadProjects() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch('/api/public/projects', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        const result = await response.json().catch(() => null);

        if (!active) return;

        if (!response.ok || !result?.success) {
          throw new Error(
            result?.error || 'Unable to load projects.'
          );
        }

        setProjects(
          Array.isArray(result.projects)
            ? result.projects
            : []
        );
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load projects.'
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadProjects();

    return () => {
      active = false;
      controller.abort();
    };
  }, [retryCount]);

  // Close the project modal using Escape.
// Also prevent background page scrolling while the modal is open.
useEffect(() => {
  if (!selectedProject) return;

  // Keep a non-null reference for the keyboard event handler.
  const project = selectedProject;

  const previousOverflow = document.body.style.overflow;

  document.body.style.overflow = 'hidden';

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      setSelectedProject(null);
    }

    if (event.key === 'ArrowRight') {
      const images = getProjectImages(project);

      if (images.length > 1) {
        setActiveImageIndex((current) =>
          (current + 1) % images.length
        );
      }
    }

    if (event.key === 'ArrowLeft') {
      const images = getProjectImages(project);

      if (images.length > 1) {
        setActiveImageIndex((current) =>
          (current - 1 + images.length) % images.length
        );
      }
    }
  }

  window.addEventListener('keydown', handleKeyDown);

  return () => {
    document.body.style.overflow = previousOverflow;
    window.removeEventListener('keydown', handleKeyDown);
  };
}, [selectedProject]);

  function openProject(project: PublicProject) {
    setActiveImageIndex(0);
    setSelectedProject(project);
  }

  function closeProject() {
    setSelectedProject(null);
    setActiveImageIndex(0);
  }

  function showPreviousImage() {
    if (!selectedProject) return;

    const images = getProjectImages(selectedProject);

    if (images.length <= 1) return;

    setActiveImageIndex((current) =>
      (current - 1 + images.length) % images.length
    );
  }

  function showNextImage() {
    if (!selectedProject) return;

    const images = getProjectImages(selectedProject);

    if (images.length <= 1) return;

    setActiveImageIndex((current) =>
      (current + 1) % images.length
    );
  }

  function handleImageError(url: string) {
    setFailedImageUrls((previous) => {
      const updated = new Set(previous);
      updated.add(url);
      return updated;
    });
  }

  const selectedImages = selectedProject
    ? getProjectImages(selectedProject)
    : [];

  const activeImage = selectedImages[activeImageIndex] ?? null;

  return (
    <>
      <section
        className="projects-section section-padding"
        id="projects"
      >
        <div className="container">

          {/* SECTION HEADER */}
          <div className="section-label">
            <span>04 / PROJECT PORTFOLIO</span>
            <div />
          </div>

          <div className="projects-heading">
            <div>
              <h2>
                Our Project
                <span> Portfolio.</span>
              </h2>

              <p>
                Explore selected engineering projects approved
                for public presentation.
              </p>
            </div>

            <span className="portfolio-status">
              <span className="status-dot" />
              ADMIN-APPROVED CONTENT ONLY
            </span>
          </div>

          {/* LOADING STATE */}
          {loading ? (
            <div className="portfolio-empty">
              <FolderKanban size={32} />

              <h3>Loading project portfolio...</h3>

              <p>
                Please wait while we retrieve the published projects.
              </p>
            </div>
          ) : error ? (

            /* ERROR STATE */
            <div className="portfolio-empty">
              <div className="portfolio-empty-icon">
                <FolderKanban size={35} />
              </div>

              <h3>Unable to load projects.</h3>

              <p>{error}</p>

              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Try Again
              </button>
            </div>
          ) : projects.length === 0 ? (

            /* EMPTY STATE */
            <div className="portfolio-empty">
              <div className="portfolio-empty-icon">
                <FolderKanban size={35} />
              </div>

              <span>PROJECT GALLERY</span>

              <h3>
                Project showcases will appear here.
              </h3>

              <p>
                Approved projects will be displayed once they
                are published through the Admin Portal.
              </p>
            </div>
          ) : (

            /* PROJECT CARDS */
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">

              {projects.map((project) => {
                const projectImages = getProjectImages(project);

                const displayImage = projectImages.find(
                  (image) => !failedImageUrls.has(image.url)
                );

                return (
                  <article
                    key={project.id}
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition duration-500 hover:-translate-y-1 hover:shadow-xl"
                  >

                    {/* PROJECT IMAGE */}
                    <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">

                      {displayImage ? (
                        <img
                          src={displayImage.url}
                          alt={
                            displayImage.altText ||
                            `${project.title} project`
                          }
                          loading="lazy"
                          decoding="async"
                          onError={() =>
                            handleImageError(displayImage.url)
                          }
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-400">
                          <ImageIcon size={42} />
                        </div>
                      )}

                      {project.isFeatured && (
                        <span className="absolute left-4 top-4 rounded-full bg-blue-600 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                          Featured Project
                        </span>
                      )}

                      {projectImages.length > 1 && (
                        <span className="absolute bottom-4 right-4 rounded-full bg-black/70 px-3 py-1.5 text-[10px] font-semibold text-white">
                          <ImageIcon
                            size={12}
                            className="mr-1 inline"
                          />
                          {projectImages.length} Photos
                        </span>
                      )}
                    </div>

                    {/* PROJECT INFORMATION */}
                    <div className="space-y-4 p-5">

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
                          {project.category}
                        </span>

                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-bold text-emerald-700">
                          Publicly Approved
                        </span>
                      </div>

                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          {project.title}
                        </h3>

                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          {project.summary}
                        </p>
                      </div>

                      {project.publicLocation && (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <MapPin
                            size={15}
                            className="shrink-0"
                          />

                          <span>{project.publicLocation}</span>
                        </div>
                      )}

                      {project.completionDate && (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <CalendarDays
                            size={15}
                            className="shrink-0"
                          />

                          <span>
                            Completed {formatDate(project.completionDate)}
                          </span>
                        </div>
                      )}

                      {project.clientNameApproved &&
                        project.publicClientName?.trim() && (
                          <p className="text-xs text-slate-500">
                            Client: {project.publicClientName}
                          </p>
                        )}

                      {project.projectNumber && (
                        <div className="border-t border-slate-100 pt-3">
                          <span className="block text-[9px] font-bold uppercase tracking-widest text-slate-400">
                            Project Reference
                          </span>

                          <span className="mt-1 block text-xs font-semibold text-slate-600">
                            {project.projectNumber}
                          </span>
                        </div>
                      )}

                      {project.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {project.tags.map((tag, index) => (
                            <span
                              key={`${tag}-${index}`}
                              className="rounded-md bg-slate-100 px-2 py-1 text-[10px] text-slate-600"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* VIEW PROJECT BUTTON */}
                      <div className="border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          onClick={() => openProject(project)}
                          className="flex w-full items-center justify-between rounded-lg bg-slate-900 px-4 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-blue-700"
                        >
                          <span>View Project Details</span>

                          <ArrowUpRight
                            size={17}
                            className="transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                          />
                        </button>
                      </div>

                    </div>
                  </article>
                );
              })}

            </div>
          )}

          {/* PRIVACY NOTICE */}
          <p className="privacy-note mt-8">
            Only projects approved for public display are shown.
            Private customer information and confidential
            engineering documents are not included.
          </p>

        </div>
      </section>

      {/* PROJECT DETAILS MODAL */}
      {selectedProject && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeProject();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
            className="relative my-auto w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >

            {/* MODAL HEADER */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-7">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-600">
                  PROJECT PORTFOLIO
                </span>

                <p className="mt-1 text-xs text-slate-500">
                  Project details and approved media
                </p>
              </div>

              <button
                type="button"
                onClick={closeProject}
                aria-label="Close project details"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="max-h-[80vh] overflow-y-auto">

              {/* MODAL IMAGE GALLERY */}
              <div className="relative bg-slate-950">

                {activeImage &&
                !failedImageUrls.has(activeImage.url) ? (
                  <div className="relative flex min-h-[240px] items-center justify-center sm:min-h-[420px]">
                    <img
                      src={activeImage.url}
                      alt={
                        activeImage.altText ||
                        `${selectedProject.title} project image`
                      }
                      onError={() =>
                        handleImageError(activeImage.url)
                      }
                      className="max-h-[420px] w-full object-contain"
                    />

                    {selectedImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={showPreviousImage}
                          aria-label="Previous project image"
                          className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg transition hover:bg-white"
                        >
                          <ChevronLeft size={22} />
                        </button>

                        <button
                          type="button"
                          onClick={showNextImage}
                          aria-label="Next project image"
                          className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg transition hover:bg-white"
                        >
                          <ChevronRight size={22} />
                        </button>
                      </>
                    )}

                    <span className="absolute bottom-4 right-4 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold text-white">
                      {activeImageIndex + 1} / {selectedImages.length}
                    </span>
                  </div>
                ) : (
                  <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-slate-400 sm:min-h-[350px]">
                    <ImageIcon size={48} />

                    <span className="text-sm">
                      No project image available.
                    </span>
                  </div>
                )}

              </div>

              {/* IMAGE THUMBNAILS */}
              {selectedImages.length > 1 && (
                <div className="flex gap-3 overflow-x-auto border-b border-slate-100 bg-slate-50 p-4">
                  {selectedImages.map((image, index) => (
                    <button
                      key={`${image.url}-${index}`}
                      type="button"
                      onClick={() => setActiveImageIndex(index)}
                      aria-label={`View project image ${index + 1}`}
                      aria-pressed={activeImageIndex === index}
                      className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                        activeImageIndex === index
                          ? 'border-blue-600'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={image.url}
                        alt={image.altText || `Project image ${index + 1}`}
                        loading="lazy"
                        onError={() => handleImageError(image.url)}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* PROJECT DETAILS */}
              <div className="space-y-6 p-5 sm:p-7">

                <div>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-700">
                      {selectedProject.category}
                    </span>

                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Approved for Public Display
                    </span>
                  </div>

                  <h2
                    id="project-modal-title"
                    className="text-2xl font-bold text-slate-900 sm:text-3xl"
                  >
                    {selectedProject.title}
                  </h2>

                  <p className="mt-3 text-sm leading-7 text-slate-600">
                    {selectedProject.summary}
                  </p>
                </div>

                {/* PROJECT METADATA */}
                <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">

                  {selectedProject.publicLocation && (
                    <div>
                      <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <MapPin size={14} />
                        Public Location
                      </span>

                      <p className="mt-2 text-sm font-semibold text-slate-800">
                        {selectedProject.publicLocation}
                      </p>
                    </div>
                  )}

                  {selectedProject.completionDate && (
                    <div>
                      <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <CalendarDays size={14} />
                        Completion Date
                      </span>

                      <p className="mt-2 text-sm font-semibold text-slate-800">
                        {formatDate(selectedProject.completionDate)}
                      </p>
                    </div>
                  )}

                  {selectedProject.clientNameApproved &&
                    selectedProject.publicClientName?.trim() && (
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Approved Client Name
                        </span>

                        <p className="mt-2 text-sm font-semibold text-slate-800">
                          {selectedProject.publicClientName}
                        </p>
                      </div>
                    )}

                  {selectedProject.projectNumber && (
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Project Reference
                      </span>

                      <p className="mt-2 text-sm font-semibold text-slate-800">
                        {selectedProject.projectNumber}
                      </p>
                    </div>
                  )}

                </div>

                {/* PROJECT TAGS */}
                {selectedProject.tags?.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                      Project Categories and Tags
                    </h3>

                    <div className="flex flex-wrap gap-2">
                      {selectedProject.tags.map((tag, index) => (
                        <span
                          key={`${tag}-${index}`}
                          className="rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-600"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* MODAL FOOTER */}
                <div className="border-t border-slate-100 pt-5">
                  <p className="text-xs leading-6 text-slate-500">
                    This project information and its displayed media
                    are provided for portfolio presentation.
                    Publicly displayed information is limited to
                    content approved for public viewing.
                  </p>

                  <button
                    type="button"
                    onClick={closeProject}
                    className="mt-5 w-full rounded-lg bg-slate-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700 sm:w-auto"
                  >
                    Close Project Details
                  </button>
                </div>

              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}