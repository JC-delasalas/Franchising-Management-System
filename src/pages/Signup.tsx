import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '@/components/SEO';
import { AuthLayout } from '@/components/auth/AuthLayout';
import SignupForm from '@/components/auth/SignupForm';
import EmailVerificationScreen from '@/components/auth/EmailVerificationScreen';

const Signup = () => {
  const [showEmailVerification, setShowEmailVerification] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState('');

  const handleVerificationRequired = (email: string) => {
    setVerificationEmail(email);
    setShowEmailVerification(true);
  };

  if (showEmailVerification) {
    return <EmailVerificationScreen email={verificationEmail} />;
  }

  return (
    <>
      <SEO title="Create account - FranchiseHub" description="Create a FranchiseHub account for your franchise network." noIndex />
      <AuthLayout>
        <h1 className="text-[22px] font-semibold leading-tight tracking-tight">Create your account</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Head office will link your account to your branches after you verify your email.
        </p>
        <div className="mt-8">
          <SignupForm onVerificationRequired={handleVerificationRequired} />
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </AuthLayout>
    </>
  );
};

export default Signup;
