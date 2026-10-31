"use client";

import React, { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { UserProfile, UserRole } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("client");
  const [company, setCompany] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try { setUsers((await api.users()).users); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load accounts."); }
  }, []);
  useEffect(() => {
    const initialLoad = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(initialLoad);
  }, [refresh]);

  async function provision(event: FormEvent) {
    event.preventDefault(); setBusy(true); setNotice(""); setError("");
    try {
      const result = await api.createUser({ fullName, email, role, company: company || undefined });
      setNotice(result.message);
      setFullName(""); setEmail(""); setCompany("");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to provision account."); }
    finally { setBusy(false); }
  }

  async function resendActivation(account: UserProfile) {
    setBusy(true); setNotice(""); setError("");
    try { setNotice((await api.resendUserActivation(account.id)).message); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to resend activation."); }
    finally { setBusy(false); }
  }

  if (user?.role !== "admin") return <main className="mx-auto max-w-3xl p-8 text-zinc-200">Admin access required.</main>;

  return <main className="mx-auto w-full max-w-6xl space-y-8 px-5 py-10 sm:px-8">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-6"><div><Link href="/admin" className="text-sm text-[var(--primary)] hover:underline">← Admin portal</Link><h1 className="mt-3 text-3xl font-bold text-white sm:text-4xl">Accounts & invitations</h1><p className="mt-2 text-base text-zinc-400">Provision client, editor, or admin access. Invitees set their own password and verify email before login.</p></div><button onClick={() => void refresh()} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-white">Refresh</button></header>
    {notice && <p role="status" className="rounded-lg border border-[var(--primary)]/30 bg-[var(--primary)]/10 p-4 text-sm text-zinc-100">{notice}</p>}
    {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>}
    <form onSubmit={provision} className="grid gap-4 rounded-2xl border border-zinc-800 bg-[var(--card)] p-6 sm:grid-cols-2">
      <h2 className="sm:col-span-2 text-xl font-semibold text-white">New invitation</h2>
      <label className="text-sm text-zinc-300">Full name<input required maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-2 w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white" /></label>
      <label className="text-sm text-zinc-300">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white" /></label>
      <label className="text-sm text-zinc-300">Role<select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="mt-2 w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white"><option value="client">Client</option><option value="editor">Editor</option><option value="admin">Admin</option></select></label>
      <label className="text-sm text-zinc-300">Company (optional)<input maxLength={120} value={company} onChange={(e) => setCompany(e.target.value)} className="mt-2 w-full rounded-lg border border-zinc-700 bg-[var(--surface)] px-4 py-3 text-base text-white" /></label>
      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-zinc-400">Submitting creates a pending account and requests one activation email to that address. Current Preview sender restrictions may reject it.</p><button disabled={busy} className="rounded-lg bg-[var(--primary)] px-5 py-3 text-base font-bold text-black disabled:opacity-60">{busy ? "Working…" : "Create account & invite"}</button></div>
    </form>
    <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-[var(--card)]"><h2 className="border-b border-zinc-800 p-5 text-xl font-semibold text-white">Accounts</h2><div className="divide-y divide-zinc-800">{users.map((account) => <div key={account.id} className="flex flex-wrap items-center justify-between gap-4 p-5"><div><p className="text-base font-semibold text-white">{account.full_name} <span className="ml-2 rounded-full border border-zinc-700 px-2 py-1 text-xs uppercase text-zinc-300">{account.role}</span></p><p className="mt-1 text-sm text-zinc-400">{account.email}</p><p className="mt-1 text-sm text-zinc-500">{account.email_verified ? "Email verified" : account.activation_pending ? "Invitation pending" : "Email verification pending"}</p></div>{account.activation_pending && <button disabled={busy} onClick={() => void resendActivation(account)} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-[var(--primary)] disabled:opacity-60">Resend activation</button>}</div>)}</div></section>
  </main>;
}
