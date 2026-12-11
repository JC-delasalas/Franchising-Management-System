import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/button';
import { Shield } from 'lucide-react';

interface SupplierRouteGuardProps {
  children: React.ReactNode;
  requiredPermission?: 'read' | 'write';
}

/**
 * Route guard component that protects supplier management routes
 * Only allows access to users with appropriate supplier permissions
 */
export const SupplierRouteGuard: React.FC<SupplierRouteGuardProps> = ({
  children,
  requiredPermission = 'read'
}) => {
  // useAuth exposes `isLoading` (session) and loads the profile separately; wait for both
  // before deciding, otherwise a signed-in head-office user is bounced to /login.
  const { user, session, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading || (session && !user)) {
    return (
      <div className="space-y-3 p-6" aria-busy="true" aria-label="Loading">
        <div className="h-6 w-48 animate-pulse rounded bg-muted" />
        <div className="h-4 w-80 animate-pulse rounded bg-muted" />
      </div>
    );
  }

  if (!session || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check supplier access permissions
  const hasSupplierAccess = checkSupplierPermission(user.role, requiredPermission);

  if (!hasSupplierAccess) {
    return <SupplierAccessDenied userRole={user.role} requiredPermission={requiredPermission} />;
  }

  return <>{children}</>;
};

/**
 * Check if user role has required supplier permission
 */
function checkSupplierPermission(
  userRole: 'franchisor' | 'franchisee' | 'admin' | 'user',
  requiredPermission: 'read' | 'write'
): boolean {
  const permissions = {
    franchisor: { read: true, write: true },
    admin: { read: true, write: false },
    franchisee: { read: false, write: false },
    user: { read: false, write: false }
  };

  const userPermissions = permissions[userRole];
  return requiredPermission === 'read' ? userPermissions.read : userPermissions.write;
}

/**
 * Component shown when user doesn't have supplier access
 */
const SupplierAccessDenied: React.FC<{
  userRole: string;
  requiredPermission: string;
}> = ({ userRole, requiredPermission }) => {
  const getErrorMessage = () => {
    switch (userRole) {
      case 'franchisee':
        return {
          title: 'Suppliers are managed by head office',
          message: 'Head office manages approved suppliers for the whole network. For supplier questions, please contact head office.',
          suggestion: 'You can order approved products from the product catalog.'
        };
      case 'user':
        return {
          title: 'You don’t have access to suppliers',
          message: 'Staff users do not have access to supplier management functionality. This area requires franchisor-level permissions.',
          suggestion: 'Contact your location manager or franchisor if you need supplier-related information.'
        };
      case 'admin':
        return {
          title: requiredPermission === 'write' ? 'Read-only access' : 'You don’t have access to suppliers',
          message: requiredPermission === 'write' 
            ? 'Administrators have read-only access to supplier information for support purposes. You cannot modify supplier data.'
            : 'Access denied to supplier information.',
          suggestion: 'Contact a franchisor if supplier modifications are needed.'
        };
      default:
        return {
          title: 'You don’t have access to suppliers',
          message: 'You do not have permission to access supplier management.',
          suggestion: 'Contact your system administrator for assistance.'
        };
    }
  };

  const { title, message, suggestion } = getErrorMessage();

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div role="alert" className="rounded-lg border bg-card p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-md bg-muted text-muted-foreground">
            <Shield className="size-4" aria-hidden="true" />
          </div>
          <h1 className="text-base font-semibold">{title}</h1>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{message}</p>
        {suggestion && <p className="mt-2 text-sm text-muted-foreground">{suggestion}</p>}
        <div className="mt-5 flex gap-2">
          <Button variant="outline" size="sm" onClick={() => window.history.back()}>
            Go back
          </Button>
          <Button asChild size="sm">
            <Link to="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
};

/**
 * Hook to check supplier permissions in components
 */
export const useSupplierPermissions = () => {
  const { user } = useAuth();

  const hasSupplierRead = user ? checkSupplierPermission(user.role, 'read') : false;
  const hasSupplierWrite = user ? checkSupplierPermission(user.role, 'write') : false;

  return {
    hasSupplierRead,
    hasSupplierWrite,
    canViewSuppliers: hasSupplierRead,
    canManageSuppliers: hasSupplierWrite,
    userRole: user?.role
  };
};

export default SupplierRouteGuard;
