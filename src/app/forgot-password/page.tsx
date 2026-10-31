"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await api.requestPasswordReset(email.trim());
      setMessage(result.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to process this request.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-[75vh] items-center justify-center bg-[var(--background)] px-5 py-16">
      <section className="w-full max-w-md space-y-6 rounded-2xl border border-zinc-800 bg-[var(--card)] p-8 shadow-2xl sm:p-10">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--primary)]">Account access</p>
          <h1 className="mt-3 text-3xl font-bold text-white">Reset your password</h1>
          <p className="mt-3 text-base leading-7 text-zinc-400">Enter your account email. If it matches an account, we’ll send a time-limited reset link when email delivery is available.</p>
        </div>
        {message && <p role="status" className="rounded-lg border border-[var(--primary)]/30 bg-[var(--primary)]/10 p-4 text-sm text-zinc-100">{message}</p>}
        {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
          <label htmlFor="reset-email" className="block text-sm font-medium text-zinc-200">Email address</label>
          <input id="reset-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white outline-none focus:border-[var(--primary)]" />
          <button disabled={loading} className="w-full rounded-lg bg-[var(--primary)] px-5 py-3 text-base font-bold text-black hover:bg-[var(--primary-hover)] disabled:opacity-60">{loading ? "Requesting…" : "Send reset link"}</button>
        </form>
        <p className="text-center text-sm text-zinc-400"><Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">Return to sign in</Link></p>
      </section>
    </main>
  );
}
