"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  Film,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  Loader2,
  Shield,
  Scissors,
} from "lucide-react";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/dashboard";
  const accessDenied = searchParams.get("denied");

  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const loggedUser = await login(email.trim(), password);
      if (loggedUser.role === "admin") {
        router.push("/admin");
      } else if (loggedUser.role === "editor") {
        router.push("/editor");
      } else {
        router.push(redirectUrl);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Invalid email or password.";
      setErrorMessage(msg);
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-16 bg-[#050505]">
      <div className="max-w-md w-full space-y-8">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <Link href="/" className="inline-flex items-center gap-2.5 group mb-1">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-700 flex items-center justify-center text-[#FFCC00] group-hover:border-[#FFCC00] transition shadow-xl">
              <Film className="w-6 h-6" />
            </div>
          </Link>
          <span className="text-[11px] font-bold tracking-widest text-[#FFCC00] uppercase block">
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
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Clean Login Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-[#0e0f13] border border-zinc-800 rounded-2xl p-7 sm:p-8 space-y-5 shadow-2xl"
        >
          <div>
            <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full bg-[#121318] border border-zinc-700/80 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FFCC00] transition"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                Password
              </label>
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
                className="w-full bg-[#121318] border border-zinc-700/80 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FFCC00] transition"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#FFCC00] hover:bg-[#E6B800] text-black font-extrabold text-sm tracking-wider uppercase py-3.5 rounded-xl transition shadow-lg shadow-yellow-500/10 flex items-center justify-center gap-2"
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

        {/* Agency Accounts Reference (Clean, unobtrusive info) */}
        <div className="bg-[#0a0b0e] border border-zinc-800/80 rounded-xl p-4 text-xs space-y-2">
          <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
            Agency Staff Access Reference
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-zinc-400">
            <div className="p-2 rounded bg-zinc-900 border border-zinc-800">
              <span className="text-white font-semibold flex items-center gap-1">
                <Shield className="w-3 h-3 text-[#FFCC00]" /> Admin
              </span>
              <p className="font-mono text-[10px] text-zinc-400">admin@nymtvideos.com</p>
              <p className="font-mono text-[10px] text-zinc-500">Admin_NYMT_2026!</p>
            </div>
            <div className="p-2 rounded bg-zinc-900 border border-zinc-800">
              <span className="text-white font-semibold flex items-center gap-1">
                <Scissors className="w-3 h-3 text-[#FFCC00]" /> Lead Editor
              </span>
              <p className="font-mono text-[10px] text-zinc-400">editor@nymtvideos.com</p>
              <p className="font-mono text-[10px] text-zinc-500">Editor_NYMT_2026!</p>
            </div>
          </div>
        </div>

        {/* Register link */}
        <p className="text-center text-xs text-zinc-400">
          New client?{" "}
          <Link href="/signup" className="text-[#FFCC00] font-bold hover:underline">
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
        <div className="min-h-[85vh] flex items-center justify-center bg-[#050505] text-xs text-zinc-400">
          Loading portal authentication...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
