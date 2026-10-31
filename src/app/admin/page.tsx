"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Project, UserProfile } from "@/lib/types";
import { StatusBadge } from "@/components/project/StatusBadge";
import { formatDate } from "@/lib/utils";
import {
  Shield,
  Users,
  Film,
  ArrowRight,
  Search,
  AlertCircle,
  Clock,
  RefreshCw,
  Scissors,
  CheckCircle2,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";

interface ClientDirectoryEntry {
  id: string;
  name: string;
  email: string;
  company: string;
  totalProjects: number;
  activeProjects: number;
  awaitingReview: number;
  awaitingRevision: number;
  completed: number;
  latestActivity: string;
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"overview" | "clients" | "projects" | "team">("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const refreshActive = useRef(false);
  const usersLoaded = useRef(false);

  const fetchData = useCallback(async (refreshUsers = false) => {
    if (document.visibilityState !== "visible" || refreshActive.current) return;
    refreshActive.current = true;
    try {
      setError(null);
      const [projRes, usersRes] = await Promise.all([
        api.projects(),
        usersLoaded.current && !refreshUsers
          ? Promise.resolve(null)
          : api.users().then((result) => { usersLoaded.current = true; return result; }).catch(() => null),
      ]);
      const nextProjects = projRes.projects || [];
      setProjects((current) => current.length === nextProjects.length && current.every((project, index) =>
        project.id === nextProjects[index]?.id && project.updated_at === nextProjects[index]?.updated_at
      ) ? current : nextProjects);
      if (usersRes) {
        const nextUsers = usersRes.users || [];
        setUsersList((current) => current.length === nextUsers.length && current.every((account, index) =>
          account.id === nextUsers[index]?.id && account.full_name === nextUsers[index]?.full_name && account.email_verified === nextUsers[index]?.email_verified
        ) ? current : nextUsers);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin data");
    } finally {
      refreshActive.current = false;
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const firstLoad = window.setTimeout(() => void fetchData(), 0);
    const onFocus = () => void fetchData();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchData();
    }, 30_000);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(firstLoad);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchData]);

  // Global Overview Metrics
  const totalActive = projects.filter((p) => p.status !== "completed" && p.status !== "delivered");
  const inProgress = projects.filter((p) => p.status === "in_production" || p.status === "confirmed");
  const awaitingClientReview = projects.filter((p) => p.status === "ready_for_review");
  const requiringRevisions = projects.filter((p) => p.status === "revision_requested");
  const completedProjects = projects.filter((p) => p.status === "completed" || p.status === "delivered");
  const unassignedProjects = projects.filter((p) => !p.assigned_editor_id);

  // Projects needing attention: either revision requested or ready for review
  const attentionNeededProjects = projects.filter(
    (p) => p.status === "revision_requested" || p.status === "internal_review" || !p.assigned_editor_id
  );

  // Client Directory aggregation
  const clientMap = new Map<string, ClientDirectoryEntry>();

  projects.forEach((p) => {
    const existing = clientMap.get(p.client_id) || {
      id: p.client_id,
      name: p.client_name,
      email: p.client_email,
      company: p.client_company || "Direct Client",
      totalProjects: 0,
      activeProjects: 0,
      awaitingReview: 0,
      awaitingRevision: 0,
      completed: 0,
      latestActivity: p.updated_at || p.created_at,
    };

    existing.totalProjects += 1;
    if (p.status !== "completed" && p.status !== "delivered") {
      existing.activeProjects += 1;
    }
    if (p.status === "ready_for_review") {
      existing.awaitingReview += 1;
    }
    if (p.status === "revision_requested") {
      existing.awaitingRevision += 1;
    }
    if (p.status === "completed" || p.status === "delivered") {
      existing.completed += 1;
    }
    if (new Date(p.updated_at) > new Date(existing.latestActivity)) {
      existing.latestActivity = p.updated_at;
    }

    clientMap.set(p.client_id, existing);
  });

  // Also include registered clients from usersList who might not have submitted yet
  usersList
    .filter((u) => u.role === "client")
    .forEach((u) => {
      if (!clientMap.has(u.id)) {
        clientMap.set(u.id, {
          id: u.id,
          name: u.full_name,
          email: u.email,
          company: u.company_name || "Direct Client",
          totalProjects: 0,
          activeProjects: 0,
          awaitingReview: 0,
          awaitingRevision: 0,
          completed: 0,
          latestActivity: u.created_at,
        });
      }
    });

  const clientsList = Array.from(clientMap.values()).filter((c) => {
    return (
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.email.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const filteredProjects = projects.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.client_company || "").toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (statusFilter !== "all" && p.status !== statusFilter) return false;
    return true;
  });

  const editorsList = usersList.filter((u) => u.role === "editor");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-10">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--border)]">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[var(--primary)] mb-3">
            <Shield className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>Executive Studio Command</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white uppercase font-sans">
            Operations & Control
          </h1>
          <p className="text-base text-neutral-400 mt-2 max-w-2xl font-light">
            Global pipeline oversight, editor assignments, client account management, and deliverable quality control.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/admin/users" className="inline-flex items-center gap-2 border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 text-sm text-neutral-200 transition hover:border-[var(--primary)]">
            <Users className="h-4 w-4" />
            <span>Manage Accounts</span>
          </Link>
          <button
            onClick={() => {
              setIsLoading(true);
              fetchData(true);
            }}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-raised)] text-sm text-neutral-300 hover:text-white transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[var(--primary)]" : ""}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/projects/new"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black text-xs font-bold uppercase tracking-wider transition cursor-pointer"
          >
            <span>New Project</span>
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-[var(--card)] border border-[var(--border)] p-5">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400 block mb-1">
            Clients
          </span>
          <p className="text-3xl font-black text-white">{clientMap.size}</p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] p-5">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400 block mb-1">
            Active
          </span>
          <p className="text-3xl font-black text-white">{totalActive.length}</p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] p-5">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--primary)] block mb-1">
            Unassigned
          </span>
          <p className="text-3xl font-black text-[var(--primary)]">{unassignedProjects.length}</p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] p-5">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400 block mb-1">
            Review
          </span>
          <p className="text-3xl font-black text-white">{awaitingClientReview.length}</p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] p-5">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--primary)] block mb-1">
            Revisions
          </span>
          <p className="text-3xl font-black text-[var(--primary)]">{requiringRevisions.length}</p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] p-5">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-400 block mb-1">
            Completed
          </span>
          <p className="text-3xl font-black text-neutral-400">{completedProjects.length}</p>
        </div>
      </div>

      {/* Attention Required Banner */}
      {attentionNeededProjects.length > 0 && (
        <div className="bg-[#181512] border border-[var(--primary)]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[var(--primary)] shrink-0" />
            <span className="text-neutral-200">
              <strong className="text-[var(--primary)] uppercase font-mono tracking-wider mr-1.5">Attention:</strong>
              {attentionNeededProjects.length} project(s) require action (unassigned editor, internal review, or client revisions).
            </span>
          </div>
          <button
            onClick={() => {
              setActiveTab("projects");
              setStatusFilter("all");
            }}
            className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] hover:underline shrink-0"
          >
            View Projects &rarr;
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border)] overflow-x-auto pb-0 text-xs font-mono uppercase tracking-wider">
        <button
          onClick={() => setActiveTab("overview")}
          className={`flex items-center gap-2 px-5 py-3 transition border-b-2 cursor-pointer ${
            activeTab === "overview"
              ? "border-[var(--primary)] text-[var(--primary)] bg-[var(--card)]"
              : "border-transparent text-neutral-400 hover:text-white"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Overview</span>
        </button>

        <button
          onClick={() => setActiveTab("clients")}
          className={`flex items-center gap-2 px-5 py-3 transition border-b-2 cursor-pointer ${
            activeTab === "clients"
              ? "border-[var(--primary)] text-[var(--primary)] bg-[var(--card)]"
              : "border-transparent text-neutral-400 hover:text-white"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Client Directory ({clientMap.size})</span>
        </button>

        <button
          onClick={() => setActiveTab("projects")}
          className={`flex items-center gap-2 px-5 py-3 transition border-b-2 cursor-pointer ${
            activeTab === "projects"
              ? "border-[var(--primary)] text-[var(--primary)] bg-[var(--card)]"
              : "border-transparent text-neutral-400 hover:text-white"
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>All Projects ({projects.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("team")}
          className={`flex items-center gap-2 px-5 py-3 transition border-b-2 cursor-pointer ${
            activeTab === "team"
              ? "border-[var(--primary)] text-[var(--primary)] bg-[var(--card)]"
              : "border-transparent text-neutral-400 hover:text-white"
          }`}
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>Editors & Team ({editorsList.length})</span>
        </button>
      </div>

      {/* Filter / Search Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects, clients, companies..."
            className="w-full bg-[var(--card)] border border-[var(--border)] pl-10 pr-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[var(--primary)]"
          />
        </div>

        {activeTab === "projects" && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[var(--card)] border border-[var(--border)] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[var(--primary)] uppercase font-mono tracking-wider cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="confirmed">Confirmed</option>
            <option value="in_production">In Production</option>
            <option value="internal_review">Internal Review</option>
            <option value="ready_for_review">Ready for Review</option>
            <option value="revision_requested">Revision Requested</option>
            <option value="delivered">Delivered</option>
            <option value="completed">Completed</option>
          </select>
        )}
      </div>

      {/* TAB 1: OPERATIONAL OVERVIEW */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Active Projects Table */}
          <div className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Active Projects Pipeline
              </h3>
              <span className="text-xs font-mono text-neutral-400">{totalActive.length} active</span>
            </div>
            {totalActive.length === 0 ? (
              <p className="text-xs text-neutral-500 text-center py-8">No active projects right now.</p>
            ) : (
              <div className="space-y-3">
                {totalActive.slice(0, 8).map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 bg-[var(--background)] border border-[var(--border)] flex items-center justify-between gap-3 hover:border-[var(--border)] transition"
                  >
                    <div className="truncate pr-2">
                      <Link
                        href={`/admin/projects/${p.id}`}
                        className="font-bold text-white hover:text-[var(--primary)] text-sm truncate block transition"
                      >
                        {p.title}
                      </Link>
                      <span className="text-xs text-neutral-400">
                        Client: {p.client_name} • Editor:{" "}
                        <span className={p.assigned_editor_name ? "text-neutral-200" : "text-[var(--primary)] font-semibold"}>
                          {p.assigned_editor_name || "Unassigned"}
                        </span>
                      </span>
                    </div>
                    <StatusBadge status={p.status} size="sm" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Client Directory Quick Snapshot */}
          <div className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Client Accounts Snapshot
              </h3>
              <span className="text-xs font-mono text-neutral-400">{clientsList.length} accounts</span>
            </div>
            {clientsList.length === 0 ? (
              <p className="text-xs text-neutral-500 text-center py-8">No clients registered yet.</p>
            ) : (
              <div className="space-y-3">
                {clientsList.slice(0, 8).map((c) => (
                  <Link
                    key={c.id}
                    href={`/admin/clients/${c.id}`}
                    className="p-3.5 bg-[var(--background)] border border-[var(--border)] flex items-center justify-between hover:border-[var(--primary)] transition group block"
                  >
                    <div>
                      <p className="font-bold text-white group-hover:text-[var(--primary)] text-sm transition">
                        {c.name}
                      </p>
                      <p className="text-xs text-neutral-400">{c.company}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-mono text-[var(--primary)] font-bold">
                        {c.totalProjects} project(s)
                      </span>
                      <p className="text-[10px] text-neutral-500 font-mono mt-0.5">
                        {formatDate(c.latestActivity)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CLIENT DIRECTORY */}
      {activeTab === "clients" && (
        <div className="bg-[var(--card)] border border-[var(--border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--background)] border-b border-[var(--border)] text-neutral-400 uppercase font-mono tracking-wider text-[11px]">
                <tr>
                  <th className="py-4 px-5 font-semibold">Client Name</th>
                  <th className="py-4 px-5 font-semibold">Company</th>
                  <th className="py-4 px-5 font-semibold text-center">Total</th>
                  <th className="py-4 px-5 font-semibold text-center">Active</th>
                  <th className="py-4 px-5 font-semibold text-center">In Review</th>
                  <th className="py-4 px-5 font-semibold text-center">Revisions</th>
                  <th className="py-4 px-5 font-semibold text-center">Completed</th>
                  <th className="py-4 px-5 font-semibold text-right">Latest Activity</th>
                  <th className="py-4 px-5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {clientsList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-neutral-500">
                      No client accounts found matching search.
                    </td>
                  </tr>
                ) : (
                  clientsList.map((client) => (
                    <tr key={client.id} className="hover:bg-[var(--surface-raised)] transition">
                      <td className="py-4 px-5 font-bold text-white">
                        <Link
                          href={`/admin/clients/${client.id}`}
                          className="hover:text-[var(--primary)] text-sm transition"
                        >
                          {client.name}
                        </Link>
                        <p className="text-[11px] text-neutral-400 font-normal">{client.email}</p>
                      </td>
                      <td className="py-4 px-5 text-neutral-300 font-medium">{client.company}</td>
                      <td className="py-4 px-5 text-center font-bold text-white">
                        {client.totalProjects}
                      </td>
                      <td className="py-4 px-5 text-center font-bold text-[var(--primary)]">
                        {client.activeProjects}
                      </td>
                      <td className="py-4 px-5 text-center text-white font-mono">
                        {client.awaitingReview}
                      </td>
                      <td className="py-4 px-5 text-center">
                        {client.awaitingRevision > 0 ? (
                          <span className="text-black bg-[var(--primary)] font-bold px-2 py-0.5 font-mono text-[11px]">
                            {client.awaitingRevision}
                          </span>
                        ) : (
                          <span className="text-neutral-500">0</span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-center text-neutral-400 font-mono">
                        {client.completed}
                      </td>
                      <td className="py-4 px-5 text-right text-neutral-400 font-mono text-[11px]">
                        {formatDate(client.latestActivity)}
                      </td>
                      <td className="py-4 px-5 text-right">
                        <Link
                          href={`/admin/clients/${client.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-800 hover:bg-[var(--primary)] text-neutral-200 hover:text-black transition font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Manage</span>
                          <ChevronRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ALL PROJECTS TABLE */}
      {activeTab === "projects" && (
        <div className="bg-[var(--card)] border border-[var(--border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--background)] border-b border-[var(--border)] text-neutral-400 uppercase font-mono tracking-wider text-[11px]">
                <tr>
                  <th className="py-4 px-5 font-semibold">Project Title</th>
                  <th className="py-4 px-5 font-semibold">Client</th>
                  <th className="py-4 px-5 font-semibold">Status</th>
                  <th className="py-4 px-5 font-semibold">Assigned Editor</th>
                  <th className="py-4 px-5 font-semibold text-center">Drafts</th>
                  <th className="py-4 px-5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-neutral-500">
                      No projects found matching current filters.
                    </td>
                  </tr>
                ) : (
                  filteredProjects.map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--surface-raised)] transition">
                      <td className="py-4 px-5">
                        <Link
                          href={`/admin/projects/${p.id}`}
                          className="font-bold text-white hover:text-[var(--primary)] text-sm block line-clamp-1 transition"
                        >
                          {p.title}
                        </Link>
                        <span className="text-[10px] text-neutral-400 uppercase font-mono">
                          {p.video_type?.replace(/_/g, " ")} • {p.aspect_ratio || "16:9"}
                        </span>
                      </td>
                      <td className="py-4 px-5">
                        <Link
                          href={`/admin/clients/${p.client_id}`}
                          className="text-neutral-200 hover:text-[var(--primary)] font-medium block"
                        >
                          {p.client_name}
                        </Link>
                        <span className="text-[11px] text-neutral-400">{p.client_company}</span>
                      </td>
                      <td className="py-4 px-5">
                        <StatusBadge status={p.status} size="sm" />
                      </td>
                      <td className="py-4 px-5">
                        {p.assigned_editor_name ? (
                          <span className="text-neutral-200 font-medium">{p.assigned_editor_name}</span>
                        ) : (
                          <span className="text-black bg-[var(--primary)] font-bold px-2 py-0.5 text-[10px] uppercase tracking-wider font-mono">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-center font-mono font-bold text-neutral-300">
                        {p.versions?.length || 0}
                      </td>
                      <td className="py-4 px-5 text-right">
                        <Link
                          href={`/admin/projects/${p.id}`}
                          className="inline-flex items-center gap-1.5 bg-neutral-800 hover:bg-[var(--primary)] text-neutral-200 hover:text-black px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition"
                        >
                          <span>Manage</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: TEAM & EDITORS */}
      {activeTab === "team" && (
        <div className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-7 space-y-6">
          <div className="border-b border-[var(--border)] pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-white uppercase tracking-tight">
                Production Editors Roster
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Editors who can be assigned to client projects. To assign an editor, open any project from the projects list.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {editorsList.map((editor) => {
              const assignedCount = projects.filter((p) => p.assigned_editor_id === editor.id).length;
              return (
                <div key={editor.id} className="p-5 bg-[var(--background)] border border-[var(--border)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase tracking-wider text-[var(--primary)]">
                      Editor
                    </span>
                    <span className="text-xs font-mono text-neutral-400">
                      {assignedCount} active
                    </span>
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-white">{editor.full_name}</h4>
                    <p className="text-xs text-neutral-400">{editor.email}</p>
                  </div>
                  <div className="pt-2 border-t border-[var(--border)] text-xs text-neutral-400 flex items-center justify-between">
                    <span>Verified: {editor.email_verified ? "Yes" : "Pending"}</span>
                    <span>Joined: {formatDate(editor.created_at)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
