"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, LogIn, Mail } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import Aurora from "@/components/react-bits/Aurora";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showResetForm, setShowResetForm] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  // Show error from URL query param (e.g. after redirect from reset-password)
  const urlError = searchParams.get("error");
  useEffect(() => {
    const urlErrorMessages: Record<string, string> = {
      reset_session_expired:
        "Your session has expired. Please request a new password reset link.",
      auth_failed:
        "Authentication failed. Please try signing in again.",
    };
    if (urlError && urlErrorMessages[urlError]) {
      setError(urlErrorMessages[urlError]);
    }
  }, [urlError]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    const redirect = searchParams.get("redirect") || "/dashboard";
    router.push(redirect);
    router.refresh();
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError("");

    const redirect = searchParams.get("redirect") || "/dashboard";

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${redirect}`,
      },
    });

    if (oauthError) {
      setError(oauthError.message);
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: `${window.location.origin}/auth/callback`,
      }
    );

    if (resetError) {
      setError(resetError.message);
      setLoading(false);
      return;
    }

    setResetSent(true);
    setLoading(false);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      {/* Aurora animated background */}
      <div className="absolute inset-0">
        <Aurora
          colorStops={["#6366f1", "#818cf8", "#a5b4fc"]}
          amplitude={0.8}
          blend={0.6}
          speed={0.8}
        />
      </div>
      {/* Overlay gradient for readability */}
      <div className="absolute inset-0 bg-gradient-to-br from-white/60 via-white/40 to-white/60" />
      <div className="relative w-full max-w-md">          <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-200">
            <span className="text-2xl font-bold text-white">S</span>
          </div>
          <h1 className="text-2xl font-bold text-black">Sales Pro</h1>
          <p className="mt-1 text-black">
            {showResetForm
              ? "Reset your password"
              : "Sign in to your account"}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-gray-200 bg-white p-8 shadow-lg">
          {showResetForm ? (
            <form onSubmit={handleResetPassword} className="space-y-4">
              {resetSent ? (
                <div className="text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100">
                    <Mail className="h-6 w-6 text-emerald-600" />
                  </div>
                  <h2 className="text-lg font-semibold text-black">
                    Check your email
                  </h2>
                  <p className="mt-2 text-sm text-black">
                    We&apos;ve sent a password reset link to{" "}
                    <span className="font-medium text-black">{email}</span>
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-6 w-full"
                    size="lg"
                    onClick={() => {
                      setShowResetForm(false);
                      setResetSent(false);
                      setError("");
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to sign in
                  </Button>
                </div>
              ) : (
                <>
                  <p className="text-sm text-black">
                    Enter your email and we&apos;ll send you a link to reset
                    your password.
                  </p>

                  <Input
                    id="reset-email"
                    label="Email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />

                  {error && (
                    <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                      {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    size="lg"
                    loading={loading}
                  >
                    <Mail className="h-4 w-4" />
                    Send Reset Link
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    size="lg"
                    onClick={() => {
                      setShowResetForm(false);
                      setError("");
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to sign in
                  </Button>
                </>
              )}
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                id="email"
                label="Email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <div>
                <Input
                  id="password"
                  label="Password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <div className="mt-1 text-right">
                  <button
                    type="button"
                    onClick={() => setShowResetForm(true)}
                    className="text-xs font-medium text-black hover:text-black"
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" size="lg" loading={loading}>
                <LogIn className="h-4 w-4" />
                Sign In
              </Button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-white px-2 text-black">or continue with</span>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                size="lg"
                loading={loading}
                onClick={handleGoogleSignIn}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    fill="#EA4335"
                  />
                </svg>
                Sign in with Google
              </Button>

              <p className="mt-6 text-center text-sm text-black">
                Don&apos;t have an account?{" "}
                <Link
                  href="/signup"
                  className="font-medium text-black hover:text-black"
                >
                  Sign up
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
