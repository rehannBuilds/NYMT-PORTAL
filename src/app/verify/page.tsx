"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";

function VerifyContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const { refreshUser, user } = useAuth();
  const started = useRef(false);
  const [status, setStatus] = useState<"loading" | "success" | "error">(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "This verification link is missing its token. Request a new link and try again.");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) return;
    api.verify(token).then(async () => {
      await refreshUser();
      setStatus("success");
    }).catch((error: unknown) => {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "This link is invalid or expired.");
    });
  }, [token, refreshUser]);

  const destination = user?.role === "admin" ? "/admin" : user?.role === "editor" ? "/editor" : "/dashboard";
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-5 py-16 bg-[var(--background)]">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[var(--card)] p-8 text-center shadow-2xl sm:p-10">
        {status === "loading" ? <>
          <Loader2 className="mx-auto mb-5 h-10 w-10 animate-spin text-[var(--primary)]" />
          <h1 className="text-3xl font-bold text-white">Confirming your email</h1>
          <p className="mt-3 text-base text-zinc-400">Please wait while we activate your account.</p>
        </> : status === "success" ? <>
          <CheckCircle2 className="mx-auto mb-5 h-12 w-12 text-[var(--primary)]" />
          <h1 className="text-3xl font-bold text-white">Email confirmed</h1>
          <p className="mt-3 text-base text-zinc-400">Your account is active. You can now open your workspace.</p>
          <Link href={destination} className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-6 py-3 font-bold text-black hover:bg-[var(--primary-hover)]">Open workspace <ArrowRight className="h-4 w-4" /></Link>
        </> : <>
          <AlertCircle className="mx-auto mb-5 h-12 w-12 text-rose-400" />
          <h1 className="text-3xl font-bold text-white">Link could not be confirmed</h1>
          <p className="mt-3 text-base text-rose-200">{message}</p>
          <Link href="/verify-email" className="mt-7 inline-flex items-center gap-2 rounded-lg border border-zinc-700 px-6 py-3 font-semibold text-white hover:border-[var(--primary)]">Request another link</Link>
        </>}
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return <Suspense fallback={<div className="flex min-h-[75vh] items-center justify-center text-zinc-400">Loading verification…</div>}><VerifyContent /></Suspense>;
}
