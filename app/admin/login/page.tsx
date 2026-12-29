
'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          password,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || 'Unable to sign in.'
        );
      }

      router.replace('/admin/dashboard');
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#071327] flex items-center justify-center p-5">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-900 text-white grid place-items-center text-2xl font-extrabold shadow-lg">
              P
            </div>

            <div className="text-left text-white">
              <strong className="block text-lg tracking-widest">
                PECE
              </strong>
              <small className="text-[9px] tracking-[3px] text-slate-400 font-bold">
                SIGN & SEAL
              </small>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 text-blue-300 text-xs font-bold tracking-[2px]">
            <ShieldCheck size={15} />
            ADMINISTRATOR ACCESS
          </div>
        </div>

        <section className="bg-white rounded-2xl p-8 shadow-2xl">
          <div className="mb-7">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl grid place-items-center mb-5">
              <LockKeyhole size={24} />
            </div>

            <h1 className="text-2xl font-bold text-slate-900">
              Welcome back.
            </h1>

            <p className="text-sm text-slate-500 mt-2">
              Sign in to manage PECE Sign and Seal.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="adminEmail"
                className="block text-xs font-bold text-slate-700 mb-2"
              >
                Email Address
              </label>

              <input
                id="adminEmail"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Enter your admin email"
                autoComplete="username"
                maxLength={160}
                required
                disabled={loading}
                className="w-full h-12 px-4 rounded-lg border border-slate-200 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="adminPassword"
                className="block text-xs font-bold text-slate-700 mb-2"
              >
                Password
              </label>

              <div className="relative">
                <input
                  id="adminPassword"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  maxLength={200}
                  required
                  disabled={loading}
                  className="w-full h-12 px-4 pr-12 rounded-lg border border-slate-200 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:bg-slate-100"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600"
                  aria-label={
                    showPassword ? 'Hide password' : 'Show password'
                  }
                  disabled={loading}
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-100 text-red-600 text-xs"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-3 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? 'Signing in...' : 'Sign In to Dashboard'}
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          <div className="flex items-center justify-center gap-2 border-t border-slate-100 mt-7 pt-5">
            <ShieldCheck size={15} className="text-green-600" />
            <span className="text-[10px] text-slate-400">
              Protected Administrator Portal
            </span>
          </div>
        </section>

        <p className="text-center text-slate-500 text-[10px] mt-7">
          © 2026 PECE Sign and Seal | pirma.elektronika
        </p>
      </div>
    </main>
  );
}
