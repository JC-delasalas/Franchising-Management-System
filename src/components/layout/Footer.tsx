import React from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/auth/AuthLayout';
import { config } from '@/config/environment';

const Footer = () => (
  <footer className="border-t bg-card" role="contentinfo">
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))] lg:px-8">
      <div>
        <BrandMark />
        <p className="mt-3 max-w-xs text-sm text-muted-foreground">
          Franchise operations software for Philippine franchisors and their branch partners.
        </p>
      </div>
      <nav aria-label="Footer">
        <h2 className="text-sm font-medium">Product</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
          <li><a href="#features" className="hover:text-foreground">Features</a></li>
          <li><a href="#how-it-works" className="hover:text-foreground">How it works</a></li>
          <li><Link to="/login" className="hover:text-foreground">Sign in</Link></li>
        </ul>
      </nav>
      <div>
        <h2 className="text-sm font-medium">Company</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
          <li><Link to="/contact" className="hover:text-foreground">Contact</Link></li>
          <li><Link to="/apply" className="hover:text-foreground">Become a franchisee</Link></li>
          <li><Link to="/blog" className="hover:text-foreground">Blog</Link></li>
          <li>
            <a href={`mailto:${config.contact.email}`} className="hover:text-foreground">
              {config.contact.email}
            </a>
          </li>
        </ul>
      </div>
    </div>
    <div className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6 lg:px-8">
        <p>© {new Date().getFullYear()} FranchiseHub. All rights reserved.</p>
        <p>Billing documents generated in FranchiseHub are internal and are not BIR official receipts or sales invoices.</p>
      </div>
    </div>
  </footer>
);

export default Footer;
