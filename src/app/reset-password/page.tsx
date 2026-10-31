"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

function ResetPasswordForm() {
  const token = useSearchParams().get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!token) return setError("This reset link is missing its token. Request a new link.");
    if (password !== confirmation) return setError("The passwords do not match.");
    setLoading(true);
    try {
      const result = await api.resetPassword(token, password);
      setMessage(result.message);
      setPassword("");
      setConfirmation("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reset the password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-[75vh] items-center justify-center bg-[var(--background)] px-5 py-16">
      <section className="w-full max-w-md space-y-6 rounded-2xl border border-zinc-800 bg-[var(--card)] p-8 shadow-2xl sm:p-10">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--primary)]">Account access</p>
          <h1 className="mt-3 text-3xl font-bold text-white">Choose a new password</h1>
          <p className="mt-3 text-base leading-7 text-zinc-400">Reset links expire after 30 minutes and can only be used once.</p>
        </div>
        {message && <p role="status" className="rounded-lg border border-[var(--primary)]/30 bg-[var(--primary)]/10 p-4 text-sm text-zinc-100">{message} <Link href="/login" className="font-bold text-[var(--primary)] underline">Sign in</Link></p>}
        {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
          <label htmlFor="new-password" className="block text-sm font-medium text-zinc-200">New password</label>
          <input id="new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white outline-none focus:border-[var(--primary)]" />
          <label htmlFor="confirm-password" className="block text-sm font-medium text-zinc-200">Confirm password</label>
          <input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white outline-none focus:border-[var(--primary)]" />
          <button disabled={loading || !token} className="w-full rounded-lg bg-[var(--primary)] px-5 py-3 text-base font-bold text-black hover:bg-[var(--primary-hover)] disabled:opacity-60">{loading ? "Updating…" : "Update password"}</button>
        </form>
        <p className="text-center text-sm text-zinc-400"><Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">Return to sign in</Link></p>
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<main className="flex min-h-[75vh] items-center justify-center bg-[var(--background)] text-zinc-400">Loading reset form…</main>}><ResetPasswordForm /></Suspense>;
}
