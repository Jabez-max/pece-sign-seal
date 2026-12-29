
import type { Metadata } from 'next';
import Link from 'next/link';

import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CircuitBoard,
  FileText,
  ClipboardCheck,
  FileCheck2,
  LockKeyhole,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';

import {
  SiteSettingsProvider,
  PublicContactIntro,
  PublicContactDetails,
  PublicFooterDescription,
  PublicCopyright,
} from '@/components/public/SiteSettingsProvider';

import PublicServicesSection from '@/components/public/PublicServicesSection';
import PublicPromotionsSection from '@/components/public/PublicPromotionsSection';
import PublicMessageButton from '@/components/public/PublicMessageButton';
import PublicProjectsSection from '@/components/public/PublicProjectsSection';
import PublicTestimonialsSection from '@/components/public/PublicTestimonialsSection';
import PublicTransactionsSection from '@/components/public/PublicTransactionsSection';
import PublicSampleDocumentsSection from '@/components/public/PublicSampleDocumentsSection';
import PublicSocialLinks from '@/components/public/PublicSocialLinks';
import PublicPartnersSection from '@/components/public/PublicPartnersSection';
import { buildPageMetadata } from '@/lib/seo-settings';

// ===========================================
// WHY CHOOSE US
// ===========================================

const advantages = [
  {
    icon: BadgeCheck,
    title: 'Professional Engineering Expertise',
    description:
      'Professional electronics engineering services guided by technical requirements and review by the responsible professional.',
  },
  {
    icon: ClipboardCheck,
    title: 'Reliable Documentation and Technical Support',
    description:
      'Organized engineering documentation and technical assistance based on project scope, specifications, and requirements.',
  },
  {
    icon: FileCheck2,
    title: 'Convenient Quotation Process',
    description:
      'A structured inquiry and quotation process to help customers communicate their requirements and receive project estimates.',
  },
  {
    icon: ShieldCheck,
    title: 'Transparent Transaction Handling',
    description:
      'Organized inquiry references, quotation records, and clear coordination throughout the transaction process.',
  },
  {
    icon: UsersRound,
    title: 'Customer-Focused Services',
    description:
      'Responsive communication and service coordination based on each customer’s project needs and requirements.',
  },
];

// ===========================================
// PROCESS
// ===========================================

const process = [
  {
    number: '01',
    title: 'Send an Inquiry',
    description:
      'Tell us about your project, location, and engineering requirements.',
  },
  {
    number: '02',
    title: 'Scope Review',
    description:
      'Your submitted requirements and supporting documents are reviewed.',
  },
  {
    number: '03',
    title: 'Receive a Quotation',
    description:
      'Receive a quotation based on the confirmed project scope.',
  },
  {
    number: '04',
    title: 'Project Coordination',
    description:
      'Proceed with the agreed documentation and project coordination.',
  },
];

// ===========================================
// WHAT WE OFFER
// Content based on the client's supplied reference.
// ===========================================

const offeringGroups = [
  {
    id: 'electronics-plan',
    label: 'Electronics Plan',
    description:
      'Electronics engineering design and plan-related services for building systems, networks, and technical installations.',
    icon: CircuitBoard,
    items: [
      'FDAS',
      'CCTV',
      'Data',
      'Audio',
      'OSP Fiber',
      'Solar PV System',
      'Telecommunications',
      'Display System',
      'Access Control System',
      'BioMedical',
      'NTC',
      'Industrial Electronics',
      'FTTH Network',
      'Broadcast System',
    ],
    artLabel: 'ENGINEERING PLAN',
    artNumber: '01',
  },
  {
    id: 'electronics-requirements',
    label: 'Electronics Requirements',
    description:
      'Technical documents and project requirements prepared according to the agreed scope and applicable review process.',
    icon: FileText,
    items: [
      'Electronics Permit',
      'Technical Specifications',
      'System Calculation',
      'Certificate of Completion',
      'PEZA Certificate of Safety and Reliability',
      'Engineering Requirements',
      'Bill of Quantities (BOQ)',
      'Preventive Maintenance Service Report (PMS)',
    ],
    artLabel: 'TECHNICAL DOCUMENTS',
    artNumber: '02',
  },
];

// ===========================================
// HOME PAGE
// ===========================================

/**
 * Homepage SEO metadata is managed through Admin > SEO Management.
 * Add a page entry with path "/" to customize its title, description,
 * keywords, canonical path, indexing, and Open Graph image.
 */
export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata(
    '/',
    'Professional Electronics Engineering Services in the Philippines',
    'PECE Sign and Seal provides professional electronics engineering sign-and-seal services, electronics plans, and technical documentation. Send an inquiry or request a quotation for your project.'
  );
}

export default function Home() {
  return (
    <SiteSettingsProvider>
      <main className="reference-home">

        {/* ===================================
            NAVIGATION
        ==================================== */}

        <header className="site-header">
          <div className="container nav-wrapper">

            <a
              href="#home"
              className="brand"
              aria-label="PECE Sign and Seal home"
            >
              <img
                src="/pece-pirma-elektronika-logo.png"
                alt="Pirma Elektronika - PECE Sign and Seal"
                className="h-12 w-auto max-w-[190px] object-contain"
              />
            </a>

            <nav className="main-nav">

              <a href="#home" className="active">
                Home
              </a>

              <a href="#what-we-offer">
                What We Offer
              </a>

              <a href="#services">
                Services
              </a>

              <a href="#projects">
                Projects
              </a>

              <a href="#testimonials">
                Testimonials
              </a>

              <a href="#transactions">
                Transactions
              </a>

              <a href="#sample-documents">
                Sample Documents
              </a>

              <a href="#partners">
                Partners
              </a>

              <a href="/faqs">
                FAQs
              </a>

              <a href="#contact">
                Contact
              </a>

              <a href="/appointment">
                Book an Appointment
              </a>

            </nav>

            <a
              href="/quotation"
              className="nav-cta"
            >
              Get a Quotation
              <ArrowUpRight size={16} />
            </a>

          </div>
        </header>

        {/* ===================================
            ACTIVE PROMOTIONS AND ANNOUNCEMENTS
        ==================================== */}

        <PublicPromotionsSection />

        {/* ===================================
            HERO VIDEO
            FULL WIDTH - NO CROPPING
            NO PLAYER CONTROLS
        ==================================== */}

        <section
          className="w-full bg-[#071327]"
          id="home"
          aria-label="PECE Sign and Seal introduction"
        >

          {/* FULL VIDEO */}
          <div className="w-full overflow-hidden bg-[#071327]">

            <video
              className="pointer-events-none block h-auto w-full"
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-label="PECE Sign and Seal promotional video"
            >
              <source
                src="/videos/pece-sign-seal-background.mp4"
                type="video/mp4"
              />

              Your browser does not support HTML5 video.
            </video>

          </div>

          {/* CLIENT-INSPIRED PECE BRAND STRIP */}
          <div className="reference-brand-panel">
            <div className="container">
              <div className="reference-brand-row">
                <div className="reference-brand-identity">
                  <a
                    href="#home"
                    className="reference-logo-frame"
                    aria-label="PECE Sign and Seal home"
                  >
                    <img
                      src="/pece-pirma-elektronika-logo.png"
                      alt="Pirma Elektronika - PECE Sign and Seal"
                    />
                  </a>

                  <div className="reference-wordmark">
                    <span>PROFESSIONAL ENGINEERING SERVICES</span>
                    <h1>PECE Sign and Seal</h1>
                    <p><strong>pirma</strong>.elektronika</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a href="/quotation" className="reference-pill-cta">
                    GET A QUOTATION
                    <ArrowUpRight size={16} />
                  </a>

                  <a
                    href="/appointment"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#c8a45d] bg-[#102b4b] px-5 py-3 text-xs font-bold tracking-[0.12em] text-white transition hover:bg-[#17416f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d7b56d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#071327]"
                    aria-label="Book an appointment with PECE Sign and Seal"
                  >
                    BOOK AN APPOINTMENT
                    <ArrowUpRight size={16} />
                  </a>
                </div>
              </div>

              <div className="reference-brand-lower">
                <p>
                  Professional Electronics Engineer sign-and-seal and
                  electronics engineering design services.
                </p>

                <div className="reference-emblem-art" aria-label="PECE engineering services emblem">
                  <div className="reference-emblem-orbit reference-orbit-one" />
                  <div className="reference-emblem-orbit reference-orbit-two" />
                  <div className="reference-emblem-center">
                    <ShieldCheck size={42} strokeWidth={1.35} />
                    <strong>PECE</strong>
                    <span>ENGINEERING SERVICES</span>
                  </div>
                </div>
              </div>

              <div className="reference-brand-actions">
                <a href="#contact" className="reference-text-link">
                  CONTACT OUR TEAM <ArrowUpRight size={14} />
                </a>
                <PublicMessageButton className="reference-message-link" />
              </div>
            </div>
          </div>

        </section>

        {/* ===================================
            WHAT WE OFFER
            CLIENT-INSPIRED ELECTRONICS PLAN / REQUIREMENTS
        ==================================== */}

        <section className="reference-offers-section" id="what-we-offer">
          <div className="container">
            <div className="reference-offers-heading">
              <div>
                <span className="reference-overline">ENGINEERING SOLUTIONS</span>
                <h2>What we <span>offer</span></h2>
              </div>
              <a href="/quotation" className="reference-pill-cta">
                GET A QUOTATION <ArrowUpRight size={16} />
              </a>
            </div>

            <div className="reference-offer-list">
              {offeringGroups.map((group, index) => {
                const Icon = group.icon;

                return (
                  <article
                    className={`reference-offer-row ${index % 2 === 1 ? 'reference-offer-row-reverse' : ''}`}
                    key={group.id}
                  >
                    <div className="reference-offer-copy">
                      <span className="reference-offer-pill">{group.label.toUpperCase()}</span>
                      <p>{group.description}</p>

                      <div className="reference-offer-items">
                        {group.items.map((item) => (
                          <span key={item}>{item}</span>
                        ))}
                      </div>

                      <a href="/quotation" className="reference-pill-cta reference-offer-cta">
                        GET A QUOTATION <ArrowUpRight size={15} />
                      </a>
                    </div>

                    <div className={`reference-document-art ${group.id}`} aria-hidden="true">
                      <div className="reference-document-topline">
                        <span>PECE / {group.artLabel}</span>
                        <span>{group.artNumber}</span>
                      </div>
                      <div className="reference-document-content">
                        <div className="reference-document-icon">
                          <Icon size={38} strokeWidth={1.25} />
                        </div>
                        <div className="reference-document-lines">
                          <i />
                          <i />
                          <i />
                        </div>
                        <div className="reference-blueprint-grid">
                          <span />
                          <span />
                          <span />
                          <span />
                          <b />
                        </div>
                      </div>
                      <div className="reference-document-footer">
                        <span>TECHNICAL OVERVIEW</span>
                        <span>ILLUSTRATIVE DISPLAY</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <p className="reference-offer-disclaimer">
              All engineering documents and sign-and-seal services are subject to
              project scope, applicable requirements, and review and authorization
              by the responsible professional.
            </p>
          </div>
        </section>

        {/* ===================================
            DYNAMIC SERVICES
            COMPONENT OWNS id="services"
        ==================================== */}

        <PublicServicesSection />

        {/* ===================================
            WHY CHOOSE US
        ==================================== */}

        <section className="advantages-section section-padding">
          <div className="container advantages-layout">

            <div className="advantages-heading">

              <div className="section-label light-label">
                <span>02 / WHY CHOOSE US</span>
                <div />
              </div>

              <h2>
                A better process
                <br />
                for every
                <br />
                <span>project.</span>
              </h2>

              <p>
                A customer-focused approach built around
                professional expertise, reliable documentation,
                transparent coordination, and responsive service.
              </p>

              <a
                href="/quotation"
                className="button-light"
              >
                Start an Inquiry
                <ArrowRight size={17} />
              </a>

            </div>

            <div className="advantages-grid">

              {advantages.map((item, index) => {
                const Icon = item.icon;

                return (
                  <article
                    className="advantage-card"
                    key={item.title}
                  >

                    <span className="advantage-number">
                      0{index + 1}
                    </span>

                    <Icon
                      size={30}
                      strokeWidth={1.5}
                    />

                    <h3>
                      {item.title}
                    </h3>

                    <p>
                      {item.description}
                    </p>

                  </article>
                );
              })}

            </div>
          </div>
        </section>

        {/* ===================================
            PROCESS
        ==================================== */}

        <section className="process-section section-padding">
          <div className="container">

            <div className="section-label">
              <span>03 / HOW IT WORKS</span>
              <div />
            </div>

            <div className="process-heading">

              <h2>
                From inquiry
                <span> to project.</span>
              </h2>

              <p>
                A straightforward process designed to keep
                project requirements and communication organized.
              </p>

            </div>

            <div className="process-grid">

              {process.map((item) => (
                <article
                  className="process-card"
                  key={item.number}
                >

                  <span>
                    {item.number}
                  </span>

                  <div className="process-line" />

                  <h3>
                    {item.title}
                  </h3>

                  <p>
                    {item.description}
                  </p>

                </article>
              ))}

            </div>
          </div>
        </section>

        {/* ===================================
            PROJECT PORTFOLIO
            DYNAMIC ADMIN-APPROVED PROJECTS
        ==================================== */}

        <PublicProjectsSection />

        {/* ===================================
            CUSTOMER TESTIMONIALS
            DYNAMIC ADMIN-APPROVED FEEDBACK
        ==================================== */}

        <PublicTestimonialsSection />

        {/* ===================================
            VERIFIED TRANSACTION RECORDS
            DYNAMIC ADMIN-APPROVED RECORDS
        ==================================== */}

        <PublicTransactionsSection />

        {/* ===================================
            REDACTED SAMPLE DOCUMENTS
            DYNAMIC ADMIN-APPROVED PDF SAMPLES
        ==================================== */}

        <PublicSampleDocumentsSection />

        {/* ===================================
            PARTNERS & INDUSTRY NETWORK
            DYNAMIC ADMIN-APPROVED PARTNERS
        ==================================== */}

        <PublicPartnersSection />

        {/* ===================================
            QUOTATION CTA
        ==================================== */}

        <section
          className="quotation-section"
          id="quotation"
        >
          <div className="container quotation-content">

            <div className="quotation-icon">
              <ClipboardCheck size={32} />
            </div>

            <div>

              <span>
                LET&apos;S DISCUSS YOUR PROJECT
              </span>

              <h2>
                Have an engineering
                <br />
                project in mind?
              </h2>

              <p>
                Start by sharing your project requirements.
                Our quotation and inquiry process will help
                organize the next steps.
              </p>

            </div>

            <a
              href="#contact"
              className="button-primary"
            >
              Contact Our Team
              <ArrowRight size={18} />
            </a>

          </div>
        </section>

        {/* ===================================
            CONTACT US
        ==================================== */}

        <section
          className="contact-section section-padding"
          id="contact"
        >
          <div className="container contact-grid">

            {/* DYNAMIC CONTACT INTRODUCTION */}
            <div>

              <div className="section-label">
                <span>06 / CONTACT US</span>
                <div />
              </div>

              <PublicContactIntro />

            </div>

            {/* DYNAMIC BUSINESS CONTACT INFORMATION */}
            <div className="contact-info-card">

              <div className="contact-info-header">
                <span>BUSINESS CONTACT INFORMATION</span>
                <LockKeyhole size={19} />
              </div>

              <PublicContactDetails />

            </div>

          </div>
        </section>

        {/* ===================================
            FOOTER
        ==================================== */}

        <footer className="site-footer">

          <div className="container footer-main">

            <a
              href="#home"
              className="brand footer-brand"
              aria-label="Pirma Elektronika - PECE Sign and Seal home"
            >
              <img
                src="/pece-pirma-elektronika-logo.png"
                alt="Pirma Elektronika - PECE Sign and Seal"
                className="h-12 w-auto max-w-[190px] object-contain"
              />
            </a>

            <PublicFooterDescription />

            <a
              href="#home"
              className="back-to-top"
            >
              Back to top ↑
            </a>

          </div>

          {/* PUBLIC SOCIAL MEDIA LINKS */}
          <div className="container">
            <PublicSocialLinks />
          </div>

          {/* INTERNAL LINKS: HELP VISITORS DISCOVER RELATED PUBLIC PAGES */}
          <div className="container border-t border-white/10 py-8">
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              <nav aria-label="Engineering services">
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-blue-200">
                  Engineering Services
                </h2>
                <ul className="mt-4 space-y-3 text-sm text-slate-300">
                  <li>
                    <Link
                      href="/services/sign-seal-for-fdas-751c81"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      FDAS Sign &amp; Seal Services
                    </Link>
                  </li>
                  <li>
                    <a
                      href="#what-we-offer"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      What We Offer
                    </a>
                  </li>
                  <li>
                    <a
                      href="#projects"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      Project Portfolio
                    </a>
                  </li>
                </ul>
              </nav>

              <nav aria-label="Customer resources">
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-blue-200">
                  Customer Resources
                </h2>
                <ul className="mt-4 space-y-3 text-sm text-slate-300">
                  <li>
                    <Link
                      href="/faqs"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      Frequently Asked Questions
                    </Link>
                  </li>
                  <li>
                    <a
                      href="#sample-documents"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      Sample Engineering Documents
                    </a>
                  </li>
                  <li>
                    <a
                      href="#transactions"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      Transaction Records
                    </a>
                  </li>
                </ul>
              </nav>

              <nav aria-label="Project actions">
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-blue-200">
                  Start a Project
                </h2>
                <ul className="mt-4 space-y-3 text-sm text-slate-300">
                  <li>
                    <Link
                      href="/quotation"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      Request a Quotation
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/appointment"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      Book an Appointment
                    </Link>
                  </li>
                  <li>
                    <a
                      href="#contact"
                      className="transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                    >
                      Contact Our Team
                    </a>
                  </li>
                </ul>
              </nav>

              <div>
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-blue-200">
                  PECE Sign and Seal
                </h2>
                <p className="mt-4 max-w-xs text-sm leading-6 text-slate-400">
                  Explore engineering services, review project information, and
                  connect with the team about your electronics engineering needs.
                </p>
                <Link
                  href="/quotation"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-white transition hover:text-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  Get a Quotation
                  <ArrowUpRight size={15} />
                </Link>
              </div>
            </div>
          </div>

          <div className="container footer-bottom">

            <PublicCopyright />

            <span>
              PHILIPPINES
            </span>

          </div>

        </footer>

      </main>
    </SiteSettingsProvider>
  );
}
