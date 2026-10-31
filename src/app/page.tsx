"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import {
  Film,
  Play,
  ArrowRight,
  CheckCircle2,
  Clock,
  Shield,
  Layers,
  MessageSquare,
  Download,
  Scissors,
  Check,
} from "lucide-react";

export default function LandingPage() {
  const { user, role } = useAuth();

  const getPortalLink = () => {
    if (!user) return "/login";
    if (role === "admin") return "/admin";
    if (role === "editor") return "/editor";
    return "/dashboard";
  };

  return (
    <div className="flex flex-col min-h-screen bg-[var(--background)] text-neutral-100">
      {/* HERO SECTION */}
      <section className="relative pt-20 pb-24 border-b border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-8">
          <div className="inline-flex items-center gap-2 bg-[var(--card)] border border-[var(--border)] px-4 py-2 text-xs font-mono uppercase tracking-[0.2em] text-[var(--primary)]">
            <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />
            <span>Browser-Native Production Agency Portal</span>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black text-white tracking-tight uppercase max-w-5xl mx-auto leading-none font-sans">
            Creative Video Editing For High-Impact Brands.
          </h1>

          <p className="text-neutral-400 text-base sm:text-lg max-w-3xl mx-auto leading-relaxed font-light">
            The dedicated client portal for NYMT Videos. Submit your video briefs and raw assets online, stream draft cuts directly in your browser, leave frame-accurate timestamped feedback, and download broadcast-ready 4K deliverables.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <Link
              href={getPortalLink()}
              className="w-full sm:w-auto px-8 py-4 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-extrabold uppercase tracking-wider text-xs transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{user ? "Enter Your Workspace" : "Access Client Portal"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/projects/new"
              className="w-full sm:w-auto px-8 py-4 bg-[var(--card)] hover:bg-[var(--surface-raised)] border border-[var(--border)] hover:border-[var(--border)] text-white font-bold uppercase tracking-wider text-xs transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Submit New Project</span>
            </Link>
          </div>

          <div className="pt-8 flex flex-wrap items-center justify-center gap-8 text-xs font-mono uppercase tracking-wider text-neutral-400">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
              <span>Zero Software Installs</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
              <span>Frame-Accurate Scrubbing</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
              <span>Structured Progress Updates</span>
            </div>
          </div>
        </div>

        {/* INTERACTIVE VIDEO REVIEW MOCKUP */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-16">
          <div className="bg-[var(--card)] border border-[var(--border)] p-3 sm:p-5 shadow-2xl">
            {/* Top Bar */}
            <div className="bg-[var(--background)] px-4 py-3 border-b border-[var(--border)] flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-neutral-700" />
                <span className="text-neutral-400 uppercase tracking-wider text-[11px]">
                  portal.nymtvideos.com / workspace / acme-q3-campaign
                </span>
              </div>
              <span className="text-[11px] bg-black text-[var(--primary)] border border-[var(--primary)]/40 px-3 py-1 font-bold uppercase tracking-wider">
                Draft 2 • Ready for Review
              </span>
            </div>

            {/* Split Video Player + Comments */}
            <div className="grid grid-cols-1 lg:grid-cols-3 p-4 gap-6 bg-[var(--background)]">
              <div className="lg:col-span-2 relative bg-black aspect-video flex items-center justify-center border border-[var(--border)] overflow-hidden group">
                <img
                  src="https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=1200&auto=format&fit=crop&q=80"
                  alt="Video Interface"
                  className="w-full h-full object-cover opacity-60"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/40" />

                <div className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[var(--primary)] text-black flex items-center justify-center shadow-2xl group-hover:scale-105 transition">
                  <Play className="w-6 h-6 ml-1 fill-black" />
                </div>

                <div className="absolute bottom-4 left-4 right-4 bg-black/85  p-3 border border-[var(--border)] space-y-2">
                  <div className="relative flex items-center w-full">
                    <div className="w-full h-1 bg-neutral-800">
                      <div className="w-1/3 h-full bg-[var(--primary)]" />
                    </div>
                    <div className="absolute left-[33%] -top-1.5 w-3.5 h-3.5 rounded-full bg-[var(--primary)] ring-4 ring-[var(--primary)]/30" />
                  </div>
                  <div className="flex items-center justify-between text-xs text-neutral-300 font-mono">
                    <span>00:24 / 01:00</span>
                    <span className="text-[var(--primary)] font-bold">1080p60 Master Preview</span>
                  </div>
                </div>
              </div>

              {/* Comments sidebar */}
              <div className="bg-[var(--card)] p-5 border border-[var(--border)] flex flex-col justify-between space-y-4 text-xs">
                <div className="space-y-4">
                  <div className="border-b border-[var(--border)] pb-3 flex items-center justify-between">
                    <span className="font-bold text-white uppercase tracking-wider text-xs">
                      Timestamped Notes
                    </span>
                    <span className="text-[10px] text-[var(--primary)] font-mono uppercase bg-black px-2 py-0.5 border border-[var(--border)]">
                      Draft 2
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 bg-[var(--background)] border border-[var(--primary)]/40 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-[var(--primary)] font-bold">00:12</span>
                        <span className="text-neutral-400">Alex Vance</span>
                      </div>
                      <p className="text-neutral-200 text-xs leading-relaxed">
                        Emphasize company logo transition with punchier sound whoosh.
                      </p>
                    </div>

                    <div className="p-3 bg-[var(--background)] border border-[var(--border)] text-xs space-y-1 opacity-60">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-neutral-400 font-bold">00:27</span>
                        <span className="text-neutral-400 font-medium">✓ Resolved by Editor</span>
                      </div>
                      <p className="text-neutral-500 text-xs line-through leading-relaxed">
                        Adjust subtitle caption wording to match VO track.
                      </p>
                    </div>
                  </div>
                </div>

                <Link
                  href="/login"
                  className="w-full text-center py-3 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-bold uppercase tracking-wider text-xs transition block cursor-pointer"
                >
                  Open Review Studio
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW THE WORKFLOW OPERATES */}
      <section className="py-24 border-b border-[var(--border)] bg-[var(--background)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-[var(--primary)]">
              Agency Production Architecture
            </h2>
            <p className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight font-sans">
              From Raw Media To Delivery
            </p>
            <p className="text-neutral-400 text-sm font-light">
              No fragmented email threads or broken download links. The entire post-production pipeline lives in one unified platform.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              {
                step: "01",
                title: "Client Submits Brief",
                desc: "Upload raw footage, voiceovers, brand fonts, and music style preferences in Step 3.",
                icon: Layers,
              },
              {
                step: "02",
                title: "Editor Executes",
                desc: "Assigned lead editor cuts footage, adds motion design, sound mixing, and color grade.",
                icon: Scissors,
              },
              {
                step: "03",
                title: "Timestamp Review",
                desc: "Client pauses at any frame to leave actionable, pin-point revision instructions.",
                icon: MessageSquare,
              },
              {
                step: "04",
                title: "4K Master Delivery",
                desc: "Download full resolution 4K ProRes and optimized social MP4 deliverables with zero quality loss.",
                icon: Download,
              },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.step}
                  className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-7 flex flex-col justify-between space-y-6 group hover:border-[var(--border)] transition"
                >
                  <div className="space-y-4">
                    <span className="font-mono text-3xl font-black text-neutral-700 block group-hover:text-[var(--primary)] transition">
                      {s.step}
                    </span>
                    <div className="w-10 h-10 bg-[var(--background)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-white text-base uppercase tracking-tight">{s.title}</h3>
                    <p className="text-neutral-400 text-xs leading-relaxed font-light">{s.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CORE PORTAL CAPABILITIES */}
      <section className="py-24 bg-[var(--background)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-[var(--primary)]">
              Built For Speed & Control
            </h2>
            <p className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight font-sans">
              Production-Grade Operations
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="bg-[var(--card)] border border-[var(--border)] p-7 space-y-3">
              <Film className="w-6 h-6 text-[var(--primary)]" />
              <h3 className="font-bold text-white text-base uppercase tracking-tight">
                Browser HTML5 Player
              </h3>
              <p className="text-neutral-400 text-xs leading-relaxed font-light">
                Stream 1080p and 4K draft cuts instantly in Chrome, Safari, and Edge without installing cumbersome desktop applications.
              </p>
            </div>

            <div className="bg-[var(--card)] border border-[var(--border)] p-7 space-y-3">
              <MessageSquare className="w-6 h-6 text-[var(--primary)]" />
              <h3 className="font-bold text-white text-base uppercase tracking-tight">
                Timestamp Revision Pins
              </h3>
              <p className="text-neutral-400 text-xs leading-relaxed font-light">
                Pin feedback to specific seconds and frames. Editors address each comment as a verifiable checklist with persistent status.
              </p>
            </div>

            <div className="bg-[var(--card)] border border-[var(--border)] p-7 space-y-3">
              <Shield className="w-6 h-6 text-[var(--primary)]" />
              <h3 className="font-bold text-white text-base uppercase tracking-tight">
                Strict Role Permissions
              </h3>
              <p className="text-neutral-400 text-xs leading-relaxed font-light">
                Clients see only their projects. Editors see assigned pipelines. Agency internal financial margins remain strictly private.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
