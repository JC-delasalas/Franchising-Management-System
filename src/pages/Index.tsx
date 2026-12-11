import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import SkipLink from '@/components/SkipLink';
import SimpleNavigation from '@/components/SimpleNavigation';
import NavigationErrorBoundary from '@/components/NavigationErrorBoundary';
import Footer from '@/components/layout/Footer';
import SEO from '@/components/SEO';
import { Button } from '@/components/ui/button';

/**
 * Public landing page (outside the app shell).
 * Copy rules: factual capabilities only — no invented stats, testimonials or logos.
 * Fee language stays "estimate"; billing documents are internal, not BIR ORs.
 */

const REPLACES = [
  {
    before: 'Sales totals sent over Messenger',
    after: 'Daily sales reports per branch, reviewed by head office',
  },
  {
    before: 'Royalty math in spreadsheets',
    after: 'Royalty and marketing fee estimates itemized from approved sales',
  },
  {
    before: 'Supply orders by text and phone',
    after: 'Catalog ordering with head-office approval and delivery tracking',
  },
  {
    before: 'Files scattered across shared drives',
    after: 'Training, marketing materials and contract documents in one place',
  },
];

const HEAD_OFFICE = [
  ['Sales review queue', 'Approve branch sales reports or return them with a note. Every decision is logged.'],
  ['Fee estimates with their basis', 'Sales basis, rate and fee shown per branch, so reconciliations start from the same numbers.'],
  ['Order approvals', 'Review branch supply orders before they are fulfilled and track them to delivery.'],
  ['Network overview', 'Branch-by-branch sales and billing status across every brand you run.'],
];

const FRANCHISEE = [
  ['Submit daily sales', 'A short form per branch, with room for proof of sales and notes for head office.'],
  ['Reorder supplies', 'Order from the approved catalog and see where each order stands.'],
  ['See what you owe and why', 'Fee estimates show the sales they are based on. Head office confirms before billing.'],
  ['Get help', 'Open a support request and follow its replies instead of chasing a chat thread.'],
];

const STEPS = [
  ['Branch submits', 'The branch reports the day’s sales, with notes and a supporting file such as a POS Z-reading or deposit slip.'],
  ['Head office reviews', 'Operations approves the report or returns it with a reason. Nothing is approved automatically.'],
  ['Finance reconciles', 'Approved sales feed the fee estimate. Finance confirms it before an internal billing document is issued.'],
];

const PRINCIPLES = [
  ['Internal billing, clearly labelled', 'Royalty billing documents are for franchisor–franchisee reconciliation. They are not BIR official receipts or sales invoices.'],
  ['Each franchisee sees only their branches', 'Row-level security in the database separates one franchisee’s data from another’s.'],
  ['People decide, the system records', 'No automatic penalties or final liability. Overdue items become notices for head office review.'],
  ['Payments as they happen today', 'Bank transfer, GCash, Maya and over-the-counter deposits, with reference numbers and proof.'],
];

const SectionHeading: React.FC<{ id: string; title: string; description: string }> = ({ id, title, description }) => (
  <div className="max-w-2xl">
    <h2 id={id} className="text-2xl font-semibold tracking-tight sm:text-[28px]">
      {title}
    </h2>
    <p className="mt-3 text-base leading-relaxed text-muted-foreground">{description}</p>
  </div>
);

const FeatureList: React.FC<{ title: string; audience: string; items: string[][] }> = ({ title, audience, items }) => (
  <div className="rounded-lg border bg-card shadow-xs">
    <div className="border-b px-6 py-4">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">{audience}</p>
    </div>
    <dl className="divide-y">
      {items.map(([t, d]) => (
        <div key={t} className="px-6 py-4">
          <dt className="text-sm font-medium">{t}</dt>
          <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{d}</dd>
        </div>
      ))}
    </dl>
  </div>
);

const Index = () => (
  <div className="min-h-screen bg-background">
    <SEO
      title="FranchiseHub — franchise operations for Philippine franchisors"
      description="One shared record for head office and branches: daily sales reports, fee estimates, supply ordering and support for Philippine franchise networks."
      keywords="franchise management software, Philippines, franchisor, royalty, sales reporting"
      url="/"
    />
    <SkipLink />

    <NavigationErrorBoundary>
      <SimpleNavigation />
    </NavigationErrorBoundary>

    <main id="main-content">
      {/* Hero */}
      <section className="border-b bg-card" aria-labelledby="hero-heading">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:px-8 lg:py-24">
          <div>
            <p className="text-sm font-medium text-primary">For Philippine franchisors</p>
            <h1 id="hero-heading" className="mt-3 text-[34px] font-semibold leading-[1.15] tracking-tight sm:text-[42px]">
              One record for head office and every branch.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
              <span translate="no">FranchiseHub</span> replaces the Messenger threads, spreadsheets and shared folders used to run a
              franchise network — sales reports, fee estimates, supply orders and support in one place.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/contact">Request a demo</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/login">Sign in</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Looking to open a branch?{' '}
              <Link to="/apply" className="font-medium text-foreground underline-offset-4 hover:underline">
                Apply as a franchisee
              </Link>
            </p>
          </div>

          <div className="rounded-lg border bg-background shadow-sm">
            <div className="hidden grid-cols-2 border-b text-xs font-medium text-muted-foreground sm:grid">
              <p className="px-5 py-3">Today</p>
              <p className="border-l px-5 py-3">With FranchiseHub</p>
            </div>
            <ul className="divide-y">
              {REPLACES.map((r) => (
                <li key={r.before} className="grid text-sm sm:grid-cols-2">
                  <p className="px-5 pb-1 pt-4 text-muted-foreground sm:pb-4">{r.before}</p>
                  <p className="flex gap-2 px-5 pb-4 pt-1 text-foreground sm:border-l sm:bg-card sm:pt-4">
                    <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{r.after}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16 py-16 lg:py-24" aria-labelledby="features-heading">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            id="features-heading"
            title="Built for both sides of the franchise"
            description="Head office gets a review-and-approve workspace across the network. Franchisees get a short list of tasks for their branches and nothing they don’t need."
          />
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <FeatureList title="Head office" audience="Operations, finance and admin teams" items={HEAD_OFFICE} />
            <FeatureList title="Franchisees" audience="Owners and branch managers" items={FRANCHISEE} />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-16 border-y bg-card py-16 lg:py-24" aria-labelledby="how-heading">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            id="how-heading"
            title="From a branch’s daily sales to a billing document"
            description="The same sales report moves through three hands. Each step is recorded with who did it and when."
          />
          <ol className="mt-10 grid gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="bg-card p-6">
                <span className="num text-sm font-medium text-muted-foreground">Step {i + 1}</span>
                <h3 className="mt-2 text-base font-semibold">{t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Principles */}
      <section className="py-16 lg:py-24" aria-labelledby="principles-heading">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            id="principles-heading"
            title="Made for how Philippine franchises actually run"
            description="Relationships with franchise partners matter. The system flags and records; your team makes the call."
          />
          <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {PRINCIPLES.map(([t, d]) => (
              <div key={t} className="border-t pt-5">
                <dt className="text-sm font-semibold">{t}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="border-t bg-sidebar py-14 text-sidebar-foreground" aria-labelledby="cta-heading">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="max-w-xl">
            <h2 id="cta-heading" className="text-xl font-semibold text-white sm:text-2xl">
              See it with your own branches.
            </h2>
            <p className="mt-2 text-sm leading-relaxed">
              We’ll walk your head-office team through a sample network set up like yours.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" variant="outline" className="border-white bg-white text-foreground hover:bg-white/90 hover:text-foreground">
              <Link to="/contact">Request a demo</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-sidebar-border bg-transparent text-white hover:bg-sidebar-accent hover:text-white"
            >
              <Link to="/login">Sign in</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>

    <Footer />
  </div>
);

export default Index;
