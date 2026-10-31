"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { dashboardForRole } from "@/lib/auth-routing";
import {
  Film,
  Lock,
  UserRound,
  ArrowRight,
  AlertCircle,
  Loader2,
} from "lucide-react";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const accessDenied = searchParams.get("denied");

  const { login } = useAuth();

  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginId || !password) return;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const loggedUser = await login(loginId.trim(), password);
      // The server role is authoritative; clients always enter their own workspace.
      router.push(dashboardForRole(loggedUser.role));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Invalid Login ID or password.";
      setErrorMessage(msg);
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-16 bg-[var(--background)]">
      <div className="max-w-md w-full space-y-8">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <Link href="/" className="inline-flex items-center gap-2.5 group mb-1">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-700 flex items-center justify-center text-[var(--primary)] group-hover:border-[var(--primary)] transition shadow-xl">
              <Film className="w-6 h-6" />
            </div>
          </Link>
          <span className="text-[11px] font-bold tracking-widest text-[var(--primary)] uppercase block">
            Client & Studio Authentication
          </span>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Sign In to NYMT Videos
          </h1>
          <p className="text-sm text-zinc-400 max-w-xs mx-auto">
            Access your post-production pipeline, draft review room, and deliverables.
          </p>
        </div>

        {accessDenied === "admin_only" && (
          <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3.5 text-xs text-rose-300 text-center">
            Administrative access required. Please sign in with an Admin account.
          </div>
        )}

        {errorMessage && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3.5 text-xs text-rose-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMessage}{errorMessage.toLowerCase().includes("verify") && <> <Link className="font-bold text-[var(--primary)] underline" href="/verify-email">Resend verification</Link></>}</span>
          </div>
        )}

        {/* Clean Login Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-7 sm:p-8 space-y-5 shadow-2xl"
        >
          <div>
            <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
              Login ID
            </label>
            <div className="relative">
              <UserRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                autoComplete="username"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="Your Login ID"
                className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)] transition"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs font-semibold text-[var(--primary)] hover:underline">Forgot password?</Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)] transition"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-extrabold text-sm tracking-wider uppercase py-3.5 rounded-xl transition shadow-lg shadow-yellow-500/10 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4 text-black" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Register link */}
        <p className="text-center text-xs text-zinc-400">
          New client?{" "}
          <Link href="/signup" className="text-[var(--primary)] font-bold hover:underline">
            Register for an editing account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[85vh] flex items-center justify-center bg-[var(--background)] text-xs text-zinc-400">
          Loading portal authentication...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
