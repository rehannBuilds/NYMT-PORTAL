"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, CheckCircle2 } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--background)] text-neutral-400 text-xs py-14 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
          {/* Brand */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className="font-black text-white text-lg tracking-tight uppercase">
                NYMT <span className="text-[var(--primary)]">VIDEOS</span>
              </span>
            </div>
            <p className="text-neutral-400 text-xs leading-relaxed max-w-sm">
              Full-service creative video editing and post-production agency. Browser-native client workspace, frame-accurate timestamp revisions, and secure 4K master delivery.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-[var(--primary)] font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
              <span>Agency Portal Active (Browser-Native)</span>
            </div>
          </div>

          {/* Client Portal Navigation */}
          <div>
            <h4 className="font-bold text-white uppercase tracking-[0.18em] text-[11px] mb-4 font-mono">
              Client Portal
            </h4>
            <ul className="space-y-2.5">
              <li>
                <Link href="/dashboard" className="hover:text-[var(--primary)] transition">
                  Client Dashboard
                </Link>
              </li>
              <li>
                <Link href="/projects/new" className="hover:text-[var(--primary)] transition">
                  Submit Video Project
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[var(--primary)] transition">
                  Client Sign In
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-[var(--primary)] transition">
                  Register Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Agency Admin & Production */}
          <div>
            <h4 className="font-bold text-white uppercase tracking-[0.18em] text-[11px] mb-4 font-mono">
              Production Suite
            </h4>
            <ul className="space-y-2.5">
              <li>
                <Link href="/editor" className="hover:text-[var(--primary)] transition flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
                  <span>Editor Workspace</span>
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-[var(--primary)] transition flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>Admin Control Center</span>
                </Link>
              </li>
              <li className="text-neutral-500">Frame-Accurate Video Scrubbing</li>
              <li className="text-neutral-500">Internal Cost Protection</li>
              <li className="text-neutral-500">Dual Draft QA Release Gate</li>
            </ul>
          </div>

          {/* Architecture */}
          <div>
            <h4 className="font-bold text-white uppercase tracking-[0.18em] text-[11px] mb-4 font-mono">
              Infrastructure
            </h4>
            <ul className="space-y-2.5 text-neutral-400">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                <span>Zero Software Installs</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                <span>Encrypted Media Storage</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                <span>Next.js 16 App Router</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                <span>Email Authentication & Verification</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[var(--border)] pt-8 flex flex-col sm:flex-row items-center justify-between text-neutral-500 text-[11px] font-mono">
          <p>© 2026 NYMT Videos Agency. All rights reserved.</p>
          <p className="mt-2 sm:mt-0">Designed for High-Growth Creators, Brands & Production Teams.</p>
        </div>
      </div>
    </footer>
  );
}
