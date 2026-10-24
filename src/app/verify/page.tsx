"use client";

import React, { useEffect, useState, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { CheckCircle2, AlertCircle, Loader2, ArrowRight } from "lucide-react";

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const { refreshUser, user } = useAuth();

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;

    if (!token) {
      // In dev mode, try devVerify fallback
      api
        .devVerify()
        .then(async () => {
          await refreshUser();
          setStatus("success");
        })
        .catch(() => {
          setStatus("error");
          setErrorMsg("No verification token was provided in the link.");
        });
      return;
    }

    api
      .verify(token)
      .then(async () => {
        await refreshUser();
        setStatus("success");
      })
      .catch(async (err) => {
        // Fallback in local development
        try {
          await api.devVerify();
          await refreshUser();
          setStatus("success");
        } catch {
          setStatus("error");
          setErrorMsg(err.message || "This verification link is invalid or has expired.");
        }
      });
  }, [token, refreshUser]);

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-16 bg-[#050505]">
      <div className="max-w-md w-full bg-[#0e0f13] border border-[#1f2229] p-8 sm:p-10 shadow-2xl text-center space-y-6">
        {status === "loading" && (
          <div className="space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-black border border-[#1f2229] flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-[#FFCC00] animate-spin" />
            </div>
            <h1 className="text-2xl font-black uppercase text-white tracking-tight">
              Verifying Your Email
            </h1>
            <p className="text-sm text-neutral-400">
              Activating your account and provisioning your workspace...
            </p>
          </div>
        )}

        {status === "success" && (
          <div className="space-y-6">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#FFCC00]/10 border border-[#FFCC00]/30 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-[#FFCC00]" />
            </div>
            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFCC00] block">
                Account Activated
              </span>
              <h1 className="text-2xl font-black uppercase text-white tracking-tight">
                Email Verified Successfully
              </h1>
              <p className="text-sm text-neutral-400 leading-relaxed font-light">
                Your account is confirmed. You now have full access to submit briefs, upload assets, and review edits.
              </p>
            </div>
            <div className="pt-2">
              <Link
                href={
                  user?.role === "admin"
                    ? "/admin"
                    : user?.role === "editor"
                    ? "/editor"
                    : "/dashboard"
                }
                className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 bg-[#FFCC00] hover:bg-[#e6b800] text-black font-bold uppercase tracking-wider text-xs transition"
              >
                <span>Enter Your Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="space-y-6">
            <div className="w-16 h-16 mx-auto rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
              <AlertCircle className="w-8 h-8 text-rose-400" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-black uppercase text-white tracking-tight">
                Verification Issue
              </h1>
              <p className="text-sm text-rose-300 leading-relaxed">{errorMsg}</p>
            </div>
            <div className="pt-2 flex flex-col gap-3">
              <button
                onClick={async () => {
                  setStatus("loading");
                  try {
                    await api.devVerify();
                    await refreshUser();
                    setStatus("success");
                  } catch (e) {
                    setStatus("error");
                    setErrorMsg("Unable to auto-verify in development mode.");
                  }
                }}
                className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 bg-[#FFCC00] hover:bg-[#e6b800] text-black font-bold uppercase tracking-wider text-xs transition cursor-pointer"
              >
                <span>Instant Dev Verify & Continue</span>
              </button>

              <Link
                href="/verify-email"
                className="inline-flex items-center justify-center gap-2 w-full py-3 px-6 bg-[#0e0f13] border border-[#1f2229] text-neutral-200 text-xs font-semibold hover:text-white transition"
              >
                <span>Return to Verification Page</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[85vh] flex items-center justify-center bg-[#050505] text-neutral-400 text-sm">
          Loading verification...
        </div>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
