import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { BrandMark } from '@/components/auth/AuthLayout';
import { useAuth } from '@/hooks/useAuth';

/** Public-site header (landing page). The app shell owns navigation once signed in. */
const SimpleNavigation: React.FC = () => {
  const { isAuthenticated, role } = useAuth();
  const workspace = role === 'franchisor' ? '/franchisor-dashboard' : '/franchisee-dashboard';

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <BrandMark />

        <div className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
          <a href="#features" className="hover:text-foreground">
            Features
          </a>
          <a href="#how-it-works" className="hover:text-foreground">
            How it works
          </a>
          <Link to="/apply" className="hover:text-foreground">
            Become a franchisee
          </Link>
          <Link to="/contact" className="hover:text-foreground">
            Contact
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <Button asChild size="sm">
              <Link to={workspace}>Open workspace</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link to="/contact">Request a demo</Link>
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
};

export default SimpleNavigation;
