"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import {
  Mail,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogOut,
  ArrowRight,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export default function VerifyEmailPage() {
  const router = useRouter();
  const { user, refreshUser, logout } = useAuth();

  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);

  const [devLinks, setDevLinks] = useState<
    { verification_url?: string; token?: string; to: string; subject: string }[]
  >([]);

  const routeToPortal = useCallback((verifiedUser: typeof user) => {
    const destination =
      verifiedUser?.role === "admin"
        ? "/admin"
        : verifiedUser?.role === "editor"
        ? "/editor"
        : "/dashboard";
    router.push(destination);
  }, [router]);

  useEffect(() => {
    if (user?.email_verified) {
      routeToPortal(user);
    }
  }, [user, routeToPortal]);

  const loadDevOutbox = useCallback(async () => {
    try {
      const data = await api.devOutbox();
      if (data.messages && data.messages.length > 0) {
        setDevLinks(data.messages);
      }
    } catch {
      // not in dev or failed
    }
  }, []);

  useEffect(() => {
    loadDevOutbox();
  }, [loadDevOutbox]);

  const handleInstantVerify = async () => {
    setIsVerifying(true);
    setResendError(null);

    try {
      const token = devLinks[0]?.token || (devLinks[0]?.verification_url ? devLinks[0].verification_url.split("token=")[1] : "");

      if (token) {
        try {
          await api.verify(token);
        } catch {
          // If token consumption had an issue, fallback directly to devVerify
          await api.devVerify(user?.email);
        }
      } else {
        await api.devVerify(user?.email);
      }

      await refreshUser();
      setVerifiedSuccess(true);

      setTimeout(() => {
        const dest =
          user?.role === "admin"
            ? "/admin"
            : user?.role === "editor"
            ? "/editor"
            : "/dashboard";
        router.push(dest);
      }, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to verify account";
      setResendError(msg);
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setResendStatus(null);
    setResendError(null);
    try {
      const res = await api.resend(user?.email);
      setResendStatus(res.message || "A verification link has been sent to your email.");
      await loadDevOutbox();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to resend email.";
      setResendError(msg);
    } finally {
      setResending(false);
    }
  };

  const handleCheckStatus = async () => {
    await refreshUser();
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-16 bg-[#050505]">
      <div className="max-w-lg w-full bg-[#0e0f13] border border-[#1f2229] p-8 sm:p-10 shadow-2xl space-y-6">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 mx-auto bg-black border border-[#1f2229] flex items-center justify-center">
            <Mail className="w-8 h-8 text-[#FFCC00]" />
          </div>
          <span className="text-xs font-mono uppercase tracking-[0.2em] text-[#FFCC00] block">
            Email Verification Required
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
            Verify Your Email
          </h1>
          <p className="text-sm text-neutral-400 leading-relaxed max-w-sm mx-auto font-light">
            We sent a verification link to{" "}
            <span className="text-white font-medium underline decoration-[#FFCC00]/40">
              {user?.email || "your registered email"}
            </span>
            . Confirm your email to activate your workspace.
          </p>
        </div>

        {/* Success Alert */}
        {verifiedSuccess && (
          <div className="p-4 bg-[#181512] border border-[#FFCC00]/40 text-xs text-[#FFCC00] flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#FFCC00] shrink-0" />
            <div className="font-semibold">
              Email verified successfully! Entering your workspace now...
            </div>
          </div>
        )}

        {/* Resend Status Alert */}
        {resendStatus && !verifiedSuccess && (
          <div className="p-4 bg-[#181512] border border-[#FFCC00]/40 text-xs text-[#FFCC00] flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#FFCC00] shrink-0 mt-0.5" />
            <span>{resendStatus}</span>
          </div>
        )}

        {/* Resend Error Alert */}
        {resendError && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{resendError}</span>
          </div>
        )}

        {/* INSTANT ONE-CLICK VERIFICATION (Always available in dev mode) */}
        <div className="bg-[#050505] border border-[#FFCC00]/50 p-5 space-y-3">
          <div className="flex items-center justify-between text-[#FFCC00] font-bold text-xs uppercase tracking-wider font-mono">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFCC00]" />
              <span>Instant Verification (Dev Mode)</span>
            </span>
            <span className="text-[10px] text-neutral-400 bg-neutral-900 border border-[#1f2229] px-2 py-0.5">
              1-Click Active
            </span>
          </div>

          <p className="text-xs text-neutral-400 leading-relaxed font-light">
            Click the button below to instantly activate this account and jump directly into your client dashboard.
          </p>

          <button
            onClick={handleInstantVerify}
            disabled={isVerifying || verifiedSuccess}
            className="w-full py-3.5 px-4 bg-[#FFCC00] hover:bg-[#e6b800] disabled:opacity-50 text-black font-extrabold uppercase tracking-wider text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            {isVerifying ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-black" />
                <span>Activating Account...</span>
              </>
            ) : verifiedSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-black" />
                <span>Verified! Redirecting...</span>
              </>
            ) : (
              <>
                <span>Click to Verify Immediately</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2">
          <button
            onClick={handleResend}
            disabled={resending || isVerifying || verifiedSuccess}
            className="w-full py-3 px-6 border border-[#1f2229] hover:border-[#FFCC00] text-neutral-300 hover:text-[#FFCC00] font-bold uppercase tracking-wider text-xs transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            <span>{resending ? "Sending Verification..." : "Resend Verification Email"}</span>
          </button>

          <button
            onClick={handleCheckStatus}
            disabled={isVerifying || verifiedSuccess}
            className="w-full py-3 px-6 bg-[#050505] hover:bg-[#161820] text-neutral-400 hover:text-white border border-[#1f2229] text-xs font-mono uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Status</span>
          </button>
        </div>

        <div className="pt-4 border-t border-[#1f2229] flex items-center justify-between text-xs text-neutral-500 font-mono">
          <button
            onClick={logout}
            className="hover:text-neutral-300 transition flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
          <Link href="/" className="hover:text-neutral-300 transition">
            Home &rarr;
          </Link>
        </div>
      </div>
    </div>
  );
}
