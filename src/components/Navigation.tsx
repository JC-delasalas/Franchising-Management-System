import { useInAppShell } from '@/components/app-shell/AppShell';

import React, { useState, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import Logo from '@/components/Logo';
import { NavigationLinks } from '@/components/navigation/NavigationLinks';
import { MobileMenu } from '@/components/navigation/MobileMenu';
import { useNavigationData } from '@/components/navigation/useNavigationData';

const Navigation = React.memo(() => {
  // Inside the app shell the shell owns navigation.
  const inShell = useInAppShell();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { navigationLinks } = useNavigationData();

  const handleNavClick = useCallback((href: string, isRoute: boolean) => {
    if (!isRoute && location.pathname !== '/') {
      window.location.href = `/${href}`;
    }
  }, [location.pathname]);

  const memoizedNavigationLinks = useMemo(() => navigationLinks, [navigationLinks]);

  if (inShell) return null;

  return (
    <nav className="sticky top-0 z-40 border-b bg-card" role="navigation" aria-label="Main navigation">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Logo size="md" />

          {/* Desktop Navigation */}
          <div className="hidden items-center gap-7 text-sm md:flex">
            <NavigationLinks 
              links={memoizedNavigationLinks}
              onNavClick={handleNavClick}
            />

            <Button asChild size="sm" className="ml-2">
              <Link to="/apply">Apply now</Link>
            </Button>
          </div>

          {/* Mobile Navigation */}
          <MobileMenu 
            navigationLinks={memoizedNavigationLinks}
            onNavClick={handleNavClick}
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />
        </div>
      </div>
    </nav>
  );
});

Navigation.displayName = 'Navigation';

export default Navigation;
