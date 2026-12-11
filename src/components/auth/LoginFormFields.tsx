import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eye, EyeOff } from 'lucide-react';

interface LoginFormFieldsProps {
  formData: {
    email: string;
    password: string;
  };
  showPassword: boolean;
  isLoading: boolean;
  onInputChange: (field: string, value: string) => void;
  onTogglePassword: () => void;
}

export const LoginFormFields: React.FC<LoginFormFieldsProps> = ({
  formData,
  showPassword,
  isLoading,
  onInputChange,
  onTogglePassword,
}) => (
  <>
    <div className="space-y-1.5">
      <Label htmlFor="email">Email or username</Label>
      <Input
        id="email"
        type="text"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        className="h-10"
        value={formData.email}
        onChange={(e) => onInputChange('email', e.target.value)}
        placeholder="name@company.com"
        required
        disabled={isLoading}
      />
    </div>

    <div className="space-y-1.5">
      <Label htmlFor="password">Password</Label>
      <div className="relative">
        <Input
          id="password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          className="h-10 pr-10"
          value={formData.password}
          onChange={(e) => onInputChange('password', e.target.value)}
          required
          disabled={isLoading}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          onClick={onTogglePassword}
          disabled={isLoading}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          aria-pressed={showPassword}
        >
          {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  </>
);
