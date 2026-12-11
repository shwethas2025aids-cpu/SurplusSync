import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Boxes, Eye, EyeOff } from 'lucide-react';
import { registerSchema } from '../validation/authSchemas';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import { getDefaultAuthenticatedRoute } from '../utils/roleHelpers';
import SystemBanner from '../components/common/SystemBanner';
import FormInput from '../components/common/FormInput';
import Button from '../components/common/Button';
import Card from '../components/common/Card';

const TRADING_ROLE_OPTIONS = [
  {
    value: 'both',
    label: 'Buyer & Seller (Both)',
    hint: 'List excess inventory and purchase from other suppliers in one account.',
  },
  {
    value: 'buyer',
    label: 'Buyer Only',
    hint: 'Post requirements, compare matches, and send purchase requests.',
  },
  {
    value: 'seller',
    label: 'Seller Only',
    hint: 'List surplus inventory, negotiate offers, and manage fulfillment.',
  },
];

export default function Register() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      businessName: '',
      ownerName: '',
      email: '',
      password: '',
      phone: '',
      businessCategory: '',
      location: '',
      address: '',
      tradingRole: 'both',
      description: '',
    },
  });

  const selectedTradingRole = watch('tradingRole');

  async function onSubmit(values) {
    setApiError('');

    try {
      const response = await registerAccount(values);
      const user = response?.data?.user || null;
      toast.success(response?.message || 'Business account registered successfully');
      navigate(getDefaultAuthenticatedRoute(user), { replace: true });
    } catch (error) {
      const message = extractErrorMessage(error, 'Registration failed. Please check your details.');
      const fieldErrors = extractFieldErrors(error);

      for (const [field, fieldMessage] of Object.entries(fieldErrors)) {
        setError(field, { type: 'server', message: fieldMessage });
      }

      setApiError(message);
      toast.error(message);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-emerald-400">
              <Boxes className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-bold text-navy-900">SurplusSync</span>
          </Link>

          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-500 sm:inline">Already have an account?</span>
            <Link
              to="/login"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Login
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <SystemBanner />
        </div>

        <Card
          title="Register Your Business"
          subtitle="Create a SurplusSync member account to list excess inventory, post requirements, or both."
        >
          {apiError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{apiError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                label="Business Name"
                placeholder="Acme Packaging Pvt Ltd"
                error={errors.businessName?.message}
                required
                {...register('businessName')}
              />
              <FormInput
                label="Owner / Contact Name"
                placeholder="Asha Verma"
                error={errors.ownerName?.message}
                required
                {...register('ownerName')}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                label="Business Email"
                type="email"
                autoComplete="email"
                placeholder="asha@acmepackaging.com"
                error={errors.email?.message}
                required
                {...register('email')}
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="register-password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Password <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Minimum 8 characters"
                    aria-invalid={Boolean(errors.password)}
                    className={`w-full rounded-lg border bg-white py-2 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                      errors.password
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
                        : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-100'
                    }`}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password ? (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {errors.password.message}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">Use at least 8 characters.</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                label="Phone Number"
                type="tel"
                placeholder="+91-9876543210"
                error={errors.phone?.message}
                required
                {...register('phone')}
              />
              <FormInput
                label="Business Category"
                placeholder="Packaging & Containers"
                error={errors.businessCategory?.message}
                required
                {...register('businessCategory')}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                label="City / Location"
                placeholder="Bengaluru"
                error={errors.location?.message}
                required
                {...register('location')}
              />
              <FormInput
                label="Business Address"
                placeholder="Plot 42, Peenya Industrial Area, Bengaluru"
                error={errors.address?.message}
                required
                {...register('address')}
              />
            </div>

            {/* Trading Capability Selection */}
            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-700">
                Trading Capability <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {TRADING_ROLE_OPTIONS.map((option) => {
                  const isSelected = selectedTradingRole === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`cursor-pointer rounded-lg border p-3 text-sm transition-colors ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          value={option.value}
                          className="accent-emerald-600"
                          {...register('tradingRole')}
                        />
                        <span className="font-semibold text-slate-900">{option.label}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{option.hint}</p>
                    </label>
                  );
                })}
              </div>
              {errors.tradingRole ? (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {errors.tradingRole.message}
                </p>
              ) : null}
            </div>

            <FormInput
              label="Business Description (Optional)"
              as="textarea"
              placeholder="Briefly describe the surplus goods you supply or source..."
              error={errors.description?.message}
              {...register('description')}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Public registration creates a standard <strong className="text-slate-700">member</strong>{' '}
                business account.
              </p>
              <Button type="submit" variant="accent" loading={isSubmitting}>
                {isSubmitting ? 'Creating Account...' : 'Create Business Account'}
              </Button>
            </div>
          </form>
        </Card>
      </main>
    </div>
  );
}
