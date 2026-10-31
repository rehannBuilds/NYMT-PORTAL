"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";

function VerifyEmailContent() {
  const params = useSearchParams();
  const { user } = useAuth();
  const [email, setEmail] = useState(params.get("email") || user?.email || "");
  const [message, setMessage] = useState(params.get("notice") || "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function resend(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await api.resend(email);
      setMessage(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send a verification email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-5 py-16 bg-[var(--background)]">
      <div className="w-full max-w-lg space-y-6 rounded-2xl border border-zinc-800 bg-[var(--card)] p-8 shadow-2xl sm:p-10">
        <div className="text-center">
          <Mail className="mx-auto mb-5 h-10 w-10 text-[var(--primary)]" />
          <p className="text-sm font-semibold uppercase tracking-[.18em] text-[var(--primary)]">One quick step</p>
          <h1 className="mt-2 text-3xl font-bold text-white">Verify your email</h1>
          <p className="mt-3 text-base leading-relaxed text-zinc-400">If a verification email arrived, open its link to activate your account and access your workspace. Email requests can be rejected by the sending provider.</p>
        </div>
        {message && <div className="flex gap-3 rounded-lg border border-[var(--primary)]/30 bg-[var(--primary)]/10 p-4 text-sm text-zinc-100"><CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--primary)]" />{message}</div>}
        {error && <div className="flex gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"><AlertCircle className="h-5 w-5 shrink-0" />{error}</div>}
        <form onSubmit={resend} className="space-y-4">
          <label className="block text-sm font-medium text-zinc-200" htmlFor="verification-email">Email address</label>
          <input id="verification-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white outline-none focus:border-[var(--primary)]" />
          <button type="submit" disabled={loading} className="w-full rounded-lg bg-[var(--primary)] px-5 py-3 text-base font-bold text-black hover:bg-[var(--primary-hover)] disabled:opacity-60">{loading ? "Sending…" : "Resend verification email"}</button>
        </form>
        <p className="text-center text-sm text-zinc-400">Already confirmed? <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">Sign in</Link></p>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={<div className="flex min-h-[75vh] items-center justify-center text-zinc-400">Loading…</div>}><VerifyEmailContent /></Suspense>;
}
