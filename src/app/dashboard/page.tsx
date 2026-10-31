"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Project } from "@/lib/types";
import { ProjectCard } from "@/components/project/ProjectCard";
import {
  Film,
  PlusCircle,
  Eye,
  Clock,
  Search,
  Download,
  Loader2,
  RefreshCw,
} from "lucide-react";

export default function ClientDashboardPage() {
  const { user, role } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const projectsRequestActive = useRef(false);

  const refreshProjects = useCallback(async () => {
    if (document.visibilityState !== "visible" || projectsRequestActive.current) return;
    projectsRequestActive.current = true;
    try {
      const data = await api.projects();
      const incoming = data.projects || [];
      setProjects((current) => current.length === incoming.length && current.every((project, index) =>
        project.id === incoming[index]?.id && project.updated_at === incoming[index]?.updated_at
      ) ? current : incoming);
    } catch (err) {
      console.error("Failed to load projects:", err);
    } finally {
      projectsRequestActive.current = false;
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const firstLoad = window.setTimeout(() => void refreshProjects(), 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshProjects();
    }, 30_000);
    window.addEventListener("focus", refreshProjects);
    return () => {
      window.clearTimeout(firstLoad);
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshProjects);
    };
  }, [refreshProjects]);

  // Metrics
  const activeProjects = projects.filter(
    (p) => p.status !== "completed" && p.status !== "delivered"
  );
  const readyForReview = projects.filter(
    (p) => p.status === "ready_for_review"
  );
  const deliveredProjects = projects.filter(
    (p) => p.status === "delivered" || p.status === "completed"
  );

  // Filtered projects
  const filteredProjects = projects.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.video_type.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (selectedFilter === "ready_for_review") return p.status === "ready_for_review";
    if (selectedFilter === "in_production")
      return p.status === "in_production" || p.status === "confirmed";
    if (selectedFilter === "delivered")
      return p.status === "delivered" || p.status === "completed";

    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 w-full space-y-8">
      {/* Welcome Banner */}
      <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-2xl">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-[var(--primary)] uppercase">
            <span className="w-2 h-2 rounded-full bg-[var(--primary)] animate-pulse" />
            <span>Creative Video Pipeline</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Client Portal — {user?.full_name || "Creator"}
          </h1>
          <p className="text-zinc-400 text-sm max-w-2xl leading-relaxed">
            {user?.company_name ? `${user.company_name} Workspace • ` : ""}
            Submit new video requests, review cuts in 4K with frame-accurate timestamp notes, and download master deliverables.
          </p>
        </div>

        <Link
          href="/projects/new"
          className="inline-flex items-center gap-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-extrabold text-xs tracking-wider uppercase px-5 py-3 rounded-xl transition shadow-lg shadow-yellow-500/10 shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Submit Project</span>
        </Link>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">
              Active Pipeline
            </span>
            <p className="text-3xl font-extrabold text-white mt-1">{activeProjects.length}</p>
            <p className="text-xs text-zinc-500 mt-1">Projects currently in production</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-yellow-400/10 border border-yellow-400/20 flex items-center justify-center text-[var(--primary)]">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div
          onClick={() => setSelectedFilter("ready_for_review")}
          className={`bg-[var(--card)] border rounded-2xl p-5 flex items-center justify-between cursor-pointer transition ${
            readyForReview.length > 0
              ? "border-yellow-400/50 bg-yellow-400/5"
              : "border-zinc-800 hover:border-zinc-700"
          }`}
        >
          <div>
            <span className="text-[11px] font-bold text-[var(--primary)] uppercase tracking-widest flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              <span>Needs Your Review</span>
            </span>
            <p className="text-3xl font-extrabold text-white mt-1">{readyForReview.length}</p>
            <p className="text-xs text-zinc-400 mt-1">Draft cuts awaiting your notes</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-yellow-400/10 border border-yellow-400/20 flex items-center justify-center text-[var(--primary)]">
            <Eye className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-widest">
              Delivered Masters
            </span>
            <p className="text-3xl font-extrabold text-white mt-1">{deliveredProjects.length}</p>
            <p className="text-xs text-zinc-500 mt-1">Final 4K renders ready to download</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Download className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 text-xs">
          {[
            { id: "all", label: `All Projects (${projects.length})` },
            { id: "ready_for_review", label: `Review Needed (${readyForReview.length})` },
            { id: "in_production", label: `In Production (${activeProjects.length})` },
            { id: "delivered", label: `Delivered (${deliveredProjects.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedFilter(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition ${
                selectedFilter === tab.id
                  ? "bg-[var(--primary)] text-black shadow-lg shadow-yellow-500/10"
                  : "bg-[var(--card)] border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects..."
            className="w-full bg-[var(--card)] border border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)] transition"
          />
        </div>
      </div>

      {/* Projects Grid */}
      {isLoading ? (
        <div className="min-h-[300px] flex items-center justify-center text-zinc-400 text-sm gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" />
          <span>Loading client pipeline...</span>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-12 text-center max-w-md mx-auto space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
            <Film className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">No Projects Found</h3>
            <p className="text-xs text-zinc-400 mt-1">
              {searchQuery ? "No video projects match your search." : "You do not have any projects in this view."}
            </p>
          </div>
          <Link
            href="/projects/new"
            className="inline-flex items-center gap-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black text-xs font-bold tracking-wider uppercase px-5 py-2.5 rounded-xl transition shadow-lg shadow-yellow-500/10"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Submit a Project</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((p) => (
            <ProjectCard key={p.id} project={p} userRole={role} />
          ))}
        </div>
      )}
    </div>
  );
}
