import React from 'react';

interface DemoAccountButtonsProps {
  onDemoLogin: (username: string, password: string) => void;
}

// Must match the seeded demo users (supabase seed). Password is shared.
const DEMO_PASSWORD = 'Demo123!';
const DEMO_ACCOUNTS = [
  { label: 'Head office', email: 'franchisor@demo.com' },
  { label: 'Franchisee', email: 'franchisee@demo.com' },
];

/** Discreet quick-fill for demo environments. Fills the form; the user still clicks Sign in. */
export const DemoAccountButtons: React.FC<DemoAccountButtonsProps> = ({ onDemoLogin }) => (
  <section aria-labelledby="demo-accounts-heading" className="mt-10 border-t pt-5">
    <h2 id="demo-accounts-heading" className="text-xs font-medium text-muted-foreground">
      Demo accounts
    </h2>
    <ul className="mt-2 divide-y rounded-md border">
      {DEMO_ACCOUNTS.map((a) => (
        <li key={a.email}>
          <button
            type="button"
            onClick={() => onDemoLogin(a.email, DEMO_PASSWORD)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="font-medium">{a.label}</span>
            <span className="truncate font-mono text-xs text-muted-foreground">{a.email}</span>
          </button>
        </li>
      ))}
    </ul>
    <p className="mt-2 text-xs text-muted-foreground">Selecting an account fills in the form. Then select Sign in.</p>
  </section>
);
