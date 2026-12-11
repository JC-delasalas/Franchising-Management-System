import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '@/components/auth/AuthLayout';

interface EmailVerificationScreenProps {
  email: string;
}

const EmailVerificationScreen: React.FC<EmailVerificationScreenProps> = ({ email }) => {
  const navigate = useNavigate();

  return (
    <AuthLayout>
      <div className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
        <Mail className="size-5" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-[22px] font-semibold leading-tight tracking-tight">Check your email</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        We sent a verification link to <span className="font-medium text-foreground">{email}</span>. Open it to activate your
        account. It can take a few minutes to arrive.
      </p>
      <Button onClick={() => navigate('/login')} className="mt-8 h-10 w-full">
        Continue to sign in
      </Button>
    </AuthLayout>
  );
};

export default EmailVerificationScreen;
