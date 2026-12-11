import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';

/**
 * Split layout for sign-in / sign-up (outside the app shell).
 * Left: the form. Right (lg+): a calm ink panel with the product name,
 * one value statement and a few factual capabilities. No imagery, no stats.
 */

export const BrandMark: React.FC<{ inverted?: boolean }> = ({ inverted }) => (
  <Link
    to="/"
    className="inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
  >
    <span
      aria-hidden="true"
      className={
        inverted
          ? 'grid size-7 place-items-center rounded-md bg-white text-[13px] font-bold text-sidebar-background'
          : 'grid size-7 place-items-center rounded-md bg-sidebar text-[13px] font-bold text-white'
      }
    >
      F
    </span>
    <span className={inverted ? 'text-[15px] font-semibold text-white' : 'text-[15px] font-semibold text-foreground'} translate="no">
      FranchiseHub
    </span>
  </Link>
);

const CAPABILITIES = [
  'Daily sales reports from every branch, reviewed and approved by head office',
  'Royalty and marketing fee estimates itemized from approved sales',
  'Branch supply ordering with approval, fulfilment and delivery tracking',
];

export const AuthLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_640px]">
    <div className="flex flex-col bg-card px-6 py-6 sm:px-10">
      <header>
        <BrandMark />
      </header>
      <main id="main-content" className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-[380px]">{children}</div>
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>© {new Date().getFullYear()} FranchiseHub</span>
        <nav aria-label="Footer" className="flex gap-4">
          <Link to="/" className="hover:text-foreground">
            Home
          </Link>
          <Link to="/contact" className="hover:text-foreground">
            Contact
          </Link>
        </nav>
      </footer>
    </div>

    <aside className="hidden border-l border-sidebar-border bg-sidebar px-12 py-10 text-sidebar-foreground lg:flex lg:flex-col" aria-label="About FranchiseHub">
      <div className="flex flex-1 flex-col justify-center">
        <div className="max-w-md">
          <p className="text-[13px] font-medium text-sidebar-muted" translate="no">
            FranchiseHub
          </p>
          <h2 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight text-white">
            Run your franchise network from one place.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-sidebar-foreground">
            Built for Philippine franchisors and their branch partners: sales, fees, supplies and support on one shared record.
          </p>
          <ul className="mt-8 space-y-4">
            {CAPABILITIES.map((c) => (
              <li key={c} className="flex gap-3 text-sm leading-relaxed">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-sidebar-border bg-sidebar-accent text-white">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="max-w-md text-xs leading-relaxed text-sidebar-muted">
        Fee figures in FranchiseHub are estimates until confirmed by head office finance. Billing documents are internal and are not BIR official receipts or sales invoices.
      </p>
    </aside>
  </div>
);

export default AuthLayout;
