import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Boxes, Eye, EyeOff, Info } from 'lucide-react';
import { loginSchema } from '../validation/authSchemas';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import { getDefaultAuthenticatedRoute } from '../utils/roleHelpers';
import SystemBanner from '../components/common/SystemBanner';
import FormInput from '../components/common/FormInput';
import Button from '../components/common/Button';
import Card from '../components/common/Card';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [apiError, setApiError] = useState('');

  const fromLocation = location.state?.from;
  const intendedPath =
    fromLocation?.pathname &&
    fromLocation.pathname !== '/login' &&
    fromLocation.pathname !== '/register'
      ? `${fromLocation.pathname}${fromLocation.search || ''}`
      : '';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  async function onSubmit(values) {
    setApiError('');

    try {
      const response = await login(values);
      const user = response?.data?.user || null;
      toast.success(response?.message || 'Logged in successfully');

      const targetPath = intendedPath || getDefaultAuthenticatedRoute(user);
      navigate(targetPath, { replace: true });
    } catch (error) {
      const message = extractErrorMessage(error, 'Login failed. Please check your credentials.');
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
            <span className="hidden text-slate-500 sm:inline">New to SurplusSync?</span>
            <Link
              to="/register"
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
            >
              Register
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-10 sm:px-6">
        <div className="mb-6">
          <SystemBanner />
        </div>

        <Card
          title="Sign In to SurplusSync"
          subtitle="Access your business account using your registered email and password."
        >
          {intendedPath ? (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
              <span>
                Please sign in to continue to <code className="font-semibold">{intendedPath}</code>.
              </span>
            </div>
          ) : null}

          {apiError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{apiError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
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
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700"
              >
                Password <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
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
              ) : null}
            </div>

            <Button type="submit" variant="primary" loading={isSubmitting} className="w-full">
              {isSubmitting ? 'Signing In...' : 'Sign In'}
            </Button>

            <p className="pt-2 text-center text-xs text-slate-500">
              Don&apos;t have a business account yet?{' '}
              <Link
                to="/register"
                className="font-semibold text-emerald-700 hover:underline"
              >
                Register here
              </Link>
            </p>
          </form>
        </Card>
      </main>
    </div>
  );
}
