import React from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FormValidation from '@/components/apply/FormValidation';
import ComponentErrorBoundary from '@/components/ui/ComponentErrorBoundary';
import SEO from '@/components/SEO';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { DemoAccountButtons } from '@/components/auth/DemoAccountButtons';
import { LoginFormFields } from '@/components/auth/LoginFormFields';
import { useLoginForm } from '@/components/auth/useLoginForm';

const LoginForm = () => {
  const { formData, isLoading, showPassword, errors, handleInputChange, handleSubmit, handleDemoLogin, setShowPassword } =
    useLoginForm();

  return (
    <div>
      <h1 className="text-[22px] font-semibold leading-tight tracking-tight">Sign in to FranchiseHub</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">Use the email address registered with your head office.</p>

      {/* Ids #email / #password and button[type=submit] are relied on by test scripts. */}
      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        <LoginFormFields
          formData={formData}
          showPassword={showPassword}
          isLoading={isLoading}
          onInputChange={handleInputChange}
          onTogglePassword={() => setShowPassword(!showPassword)}
        />

        <FormValidation errors={errors} />

        <Button type="submit" className="h-10 w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
              Signing in…
            </>
          ) : (
            'Sign in'
          )}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        New franchise partner?{' '}
        <Link to="/signup" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>

      <DemoAccountButtons onDemoLogin={handleDemoLogin} />
    </div>
  );
};

const Login = () => (
  <>
    <SEO
      title="Sign in - FranchiseHub"
      description="Sign in to FranchiseHub to manage sales reports, fees, supplies and support for your franchise network."
      noIndex
    />
    <AuthLayout>
      <ComponentErrorBoundary>
        <LoginForm />
      </ComponentErrorBoundary>
    </AuthLayout>
  </>
);

export default Login;
