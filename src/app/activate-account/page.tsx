"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { dashboardForRole } from "@/lib/auth-routing";

function ActivateContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { refreshUser } = useAuth();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function activate(event: React.FormEvent) {
    event.preventDefault();
    if (!token) { setError("This activation link is missing its token."); return; }
    if (password !== confirmation) { setError("The passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      await api.activateAccount(token, password);
      await refreshUser();
      const user = await api.me().then((result) => result.user);
      router.replace(dashboardForRole(user?.role || "client"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to activate this account.");
    } finally { setBusy(false); }
  }

  return <main className="mx-auto flex min-h-[75vh] w-full max-w-lg items-center px-5 py-16">
    <form onSubmit={activate} className="w-full space-y-5 rounded-2xl border border-zinc-800 bg-[var(--card)] p-8 shadow-2xl">
      <div><p className="text-sm font-semibold uppercase tracking-[.18em] text-[var(--primary)]">Studio invitation</p><h1 className="mt-2 text-3xl font-bold text-white">Activate your account</h1><p className="mt-3 text-base text-zinc-400">Confirm this one-time email link and choose your own password.</p></div>
      {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      <label className="block text-sm text-zinc-200">New password<input className="mt-2 w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <label className="block text-sm text-zinc-200">Confirm password<input className="mt-2 w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
      <button disabled={busy || !token} className="w-full rounded-lg bg-[var(--primary)] px-5 py-3 text-base font-bold text-black disabled:opacity-60">{busy ? "Activating…" : "Set password and activate"}</button>
      <p className="text-center text-sm text-zinc-400">Already activated? <Link className="text-[var(--primary)] hover:underline" href="/login">Sign in</Link></p>
    </form>
  </main>;
}

export default function ActivateAccountPage() {
  return <Suspense fallback={<div className="p-16 text-center text-zinc-400">Loading invitation…</div>}><ActivateContent /></Suspense>;
}
