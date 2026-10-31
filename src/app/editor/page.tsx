"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Project } from "@/lib/types";
import { StatusBadge } from "@/components/project/StatusBadge";
import {
  Film,
  Scissors,
  Clock,
  Eye,
  AlertCircle,
  ArrowRight,
  Paperclip,
  RefreshCw,
  Sparkles,
} from "lucide-react";

export default function EditorDashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const projectsRequestActive = useRef(false);

  const fetchProjects = useCallback(async () => {
    if (document.visibilityState !== "visible" || projectsRequestActive.current) return;
    projectsRequestActive.current = true;
    try {
      setError(null);
      const res = await api.projects();
      const incoming = res.projects || [];
      setProjects((current) => current.length === incoming.length && current.every((project, index) =>
        project.id === incoming[index]?.id && project.updated_at === incoming[index]?.updated_at
      ) ? current : incoming);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load assigned projects");
    } finally {
      projectsRequestActive.current = false;
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const firstLoad = window.setTimeout(() => void fetchProjects(), 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchProjects();
    }, 30_000);
    window.addEventListener("focus", fetchProjects);
    return () => {
      window.clearTimeout(firstLoad);
      window.clearInterval(interval);
      window.removeEventListener("focus", fetchProjects);
    };
  }, [fetchProjects]);

  const activeProjects = projects.filter((p) => p.status !== "completed");
  const revisionRequested = projects.filter((p) => p.status === "revision_requested");
  const inReview = projects.filter((p) => p.status === "ready_for_review");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-10">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--border)]">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[var(--primary)] mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
            Editor Production Suite
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white uppercase font-sans">
            Assigned Work
          </h1>
          <p className="text-base text-neutral-400 mt-2 max-w-2xl font-light">
            Welcome back, <span className="text-white font-medium">{user?.full_name || "Lead Editor"}</span>. Review client footage, upload new draft cuts, address timestamped revision notes, and deliver finished edits.
          </p>
        </div>

        <button
          onClick={() => {
            setIsLoading(true);
            fetchProjects();
          }}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-none border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-raised)] text-sm text-neutral-300 hover:text-white transition cursor-pointer self-start md:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[var(--primary)]" : ""}`} />
          <span>Refresh Pipeline</span>
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[var(--card)] border border-[var(--border)] p-6">
          <span className="text-xs font-mono uppercase tracking-[0.18em] text-neutral-400 block mb-2">
            Active Assigned
          </span>
          <p className="text-4xl sm:text-5xl font-black text-white tracking-tight">
            {activeProjects.length}
          </p>
          <p className="text-xs text-neutral-500 mt-2">Projects in your production queue</p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] p-6 relative overflow-hidden">
          {revisionRequested.length > 0 && (
            <div className="absolute top-0 right-0 w-2 h-full bg-[var(--primary)]" />
          )}
          <span className="text-xs font-mono uppercase tracking-[0.18em] text-[var(--primary)] flex items-center gap-1.5 mb-2">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Revisions Requested</span>
          </span>
          <p className="text-4xl sm:text-5xl font-black text-[var(--primary)] tracking-tight">
            {revisionRequested.length}
          </p>
          <p className="text-xs text-neutral-500 mt-2">Projects with pending client comments</p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] p-6">
          <span className="text-xs font-mono uppercase tracking-[0.18em] text-neutral-400 flex items-center gap-1.5 mb-2">
            <Eye className="w-3.5 h-3.5" />
            <span>Under Client Review</span>
          </span>
          <p className="text-4xl sm:text-5xl font-black text-white tracking-tight">
            {inReview.length}
          </p>
          <p className="text-xs text-neutral-500 mt-2">Draft cuts currently awaiting approval</p>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-[var(--input)] border border-rose-500/30 p-4 text-rose-300 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={fetchProjects}
            className="text-xs font-semibold text-rose-200 underline hover:text-white"
          >
            Retry
          </button>
        </div>
      )}

      {/* Assigned Projects List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-mono uppercase tracking-[0.2em] text-neutral-400">
            Pipeline Overview ({projects.length})
          </h2>
        </div>

        {isLoading ? (
          <div className="bg-[var(--card)] border border-[var(--border)] p-16 text-center">
            <div className="w-8 h-8 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-neutral-400">Loading assigned projects...</p>
          </div>
        ) : projects.length === 0 ? (
          <div className="bg-[var(--card)] border border-[var(--border)] p-16 text-center">
            <Clock className="w-10 h-10 text-neutral-600 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-white uppercase tracking-tight">
              No Projects Assigned Yet
            </h3>
            <p className="text-sm text-neutral-400 mt-1 max-w-md mx-auto">
              When the agency administrator assigns a client project to your editor account, it will appear here immediately.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {projects.map((p) => {
              const unresolvedCount = (p.comments || []).filter((c) => !c.is_resolved).length;
              const hasDrafts = (p.versions || []).length > 0;

              return (
                <div
                  key={p.id}
                  className="bg-[var(--card)] border border-[var(--border)] hover:border-[var(--border)] p-6 sm:p-7 flex flex-col justify-between space-y-6 transition group"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-400 bg-neutral-900 border border-[var(--border)] px-2.5 py-1">
                        {p.aspect_ratio || "16:9"} • {p.video_type?.replace(/_/g, " ")}
                      </span>
                      <StatusBadge status={p.status} size="sm" />
                    </div>

                    <div>
                      <h3 className="text-xl font-bold text-white group-hover:text-[var(--primary)] transition-colors leading-snug">
                        {p.title}
                      </h3>
                      {p.client_name && (
                        <p className="text-xs text-neutral-400 mt-1 font-light">
                          Client: <span className="text-neutral-200">{p.client_name}</span>
                          {p.client_company ? ` • ${p.client_company}` : ""}
                        </p>
                      )}
                      {p.description && (
                        <p className="text-sm text-neutral-400 line-clamp-2 mt-2 leading-relaxed">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Metadata Indicators */}
                  <div className="space-y-3 pt-4 border-t border-[var(--border)]">
                    <div className="grid grid-cols-2 gap-3 text-xs text-neutral-400">
                      <div className="flex items-center gap-2">
                        <Paperclip className="w-3.5 h-3.5 text-neutral-500" />
                        <span>{p.assets?.length || 0} Assets Supplied</span>
                      </div>
                      <div className="flex items-center gap-2 justify-end">
                        <Film className="w-3.5 h-3.5 text-neutral-500" />
                        <span>{p.versions?.length || 0} Draft Cut(s)</span>
                      </div>
                    </div>

                    {/* Action Alert if client requested revisions */}
                    {unresolvedCount > 0 && (
                      <div className="bg-[#181512] border border-[var(--primary)]/40 p-3 flex items-center justify-between text-xs">
                        <span className="text-[var(--primary)] font-medium flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5" />
                          {unresolvedCount} timestamp comment(s) to address
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-black bg-[var(--primary)] px-2 py-0.5 font-bold">
                          Action Needed
                        </span>
                      </div>
                    )}

                    {/* Open Button */}
                    <div className="pt-2 flex justify-end">
                      <Link
                        href={`/editor/projects/${p.id}`}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-[var(--primary)] text-black text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                      >
                        <span>Open Workspace</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
