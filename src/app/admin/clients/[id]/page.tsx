"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Project, UserProfile } from "@/lib/types";
import { StatusBadge } from "@/components/project/StatusBadge";
import { formatDate, formatFileSize, formatCurrency } from "@/lib/utils";
import {
  Users,
  ChevronLeft,
  Film,
  Paperclip,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Lock,
  Send,
  Bell,
  Eye,
  Check,
} from "lucide-react";

function ClientDetailContent() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const clientId = params?.id as string;

  const [clientProjects, setClientProjects] = useState<Project[]>([]);
  const [clientProfile, setClientProfile] = useState<UserProfile | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [internalMsg, setInternalMsg] = useState("");
  const [adminUpdateMsg, setAdminUpdateMsg] = useState("");

  const refreshData = useCallback(async () => {
    if (!clientId) return;
    try {
      const [projRes, usersRes] = await Promise.all([
        api.projects(),
        api.users().catch(() => ({ users: [] })),
      ]);

      const all = projRes.projects || [];
      const clientFiltered = all.filter((p) => p.client_id === clientId);
      setClientProjects(clientFiltered);

      if (clientFiltered.length > 0 && !selectedProjectId) {
        setSelectedProjectId(clientFiltered[0].id);
      }

      const foundUser = (usersRes.users || []).find((u) => u.id === clientId);
      if (foundUser) setClientProfile(foundUser);
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, [clientId, selectedProjectId]);

  useEffect(() => {
    const firstLoad = window.setTimeout(() => void refreshData(), 0);
    const interval = window.setInterval(() => void refreshData(), 30_000);
    window.addEventListener("focus", refreshData);
    return () => {
      window.clearTimeout(firstLoad);
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshData);
    };
  }, [refreshData]);

  const activeProject =
    clientProjects.find((p) => p.id === selectedProjectId) ||
    clientProjects[0] ||
    null;

  const clientInfo = {
    name: clientProjects[0]?.client_name || clientProfile?.full_name || "Client Account",
    email: clientProjects[0]?.client_email || clientProfile?.email || "",
    company: clientProjects[0]?.client_company || clientProfile?.company_name || "Direct Client",
  };

  const handleSendInternalMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !internalMsg.trim()) return;
    try {
      await api.addMessage(activeProject.id, internalMsg.trim());
      setInternalMsg("");
      await refreshData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to send message");
    }
  };

  const handlePostClientUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !adminUpdateMsg.trim()) return;
    try {
      await api.addUpdate(activeProject.id, {
        title: "Agency Operations Update",
        message: adminUpdateMsg.trim(),
        update_type: "status_change",
      });
      setAdminUpdateMsg("");
      await refreshData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to post update");
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="w-8 h-8 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-neutral-400">Loading client profile...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[var(--card)] p-6 border border-[var(--border)]">
        <div className="flex items-center gap-4">
          <Link
            href="/admin"
            className="p-3 bg-[var(--background)] border border-[var(--border)] text-neutral-400 hover:text-white transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[var(--primary)] font-mono font-semibold uppercase tracking-[0.2em]">
                Client Profile
              </span>
              <span className="text-[10px] bg-neutral-900 border border-[var(--border)] text-neutral-300 px-2 py-0.5 font-mono">
                {clientProjects.length} Projects Total
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight mt-1">
              {clientInfo.name}
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              {clientInfo.company} • {clientInfo.email}
            </p>
          </div>
        </div>

        {activeProject && (
          <Link
            href={`/admin/projects/${activeProject.id}`}
            className="px-5 py-2.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-bold uppercase tracking-wider text-xs transition"
          >
            Manage Active Project
          </Link>
        )}
      </div>

      {/* Project Switcher Bar for Selected Client */}
      {clientProjects.length > 1 && (
        <div className="flex items-center gap-2 bg-[var(--card)] p-4 border border-[var(--border)] overflow-x-auto text-xs">
          <span className="text-neutral-400 font-mono uppercase tracking-wider shrink-0 text-[11px]">
            Switch Project:
          </span>
          {clientProjects.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedProjectId(p.id)}
              className={`px-4 py-2 font-medium transition shrink-0 flex items-center gap-2 ${
                p.id === activeProject?.id
                  ? "bg-[var(--primary)] text-black font-bold"
                  : "bg-[var(--background)] text-neutral-400 hover:text-white border border-[var(--border)]"
              }`}
            >
              <span>{p.title}</span>
              <StatusBadge status={p.status} size="sm" showDot={false} />
            </button>
          ))}
        </div>
      )}

      {/* Active Project Full Inspection */}
      {activeProject ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left 2 Cols: Specs, Drafts & Timestamp Revisions */}
          <div className="lg:col-span-2 space-y-8">
            {/* Project Overview Card */}
            <div className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
                <div>
                  <h2 className="text-lg font-bold text-white uppercase tracking-tight">
                    {activeProject.title}
                  </h2>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    {activeProject.description || "No overview supplied"}
                  </p>
                </div>
                <StatusBadge status={activeProject.status} size="sm" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs pt-2">
                <div>
                  <span className="text-neutral-400 font-mono uppercase text-[10px] block">
                    Aspect Ratio
                  </span>
                  <p className="font-bold text-white mt-0.5">{activeProject.aspect_ratio || "16:9"}</p>
                </div>
                <div>
                  <span className="text-neutral-400 font-mono uppercase text-[10px] block">
                    Video Type
                  </span>
                  <p className="font-bold text-white mt-0.5 capitalize">
                    {activeProject.video_type?.replace(/_/g, " ")}
                  </p>
                </div>
                <div>
                  <span className="text-neutral-400 font-mono uppercase text-[10px] block">
                    Assigned Editor
                  </span>
                  <p className="font-bold text-[var(--primary)] mt-0.5">
                    {activeProject.assigned_editor_name || "Unassigned"}
                  </p>
                </div>
                <div>
                  <span className="text-neutral-400 font-mono uppercase text-[10px] block">
                    Financials
                  </span>
                  <p className="font-bold text-white mt-0.5 font-mono">
                    {formatCurrency(activeProject.price || 0)}
                  </p>
                </div>
              </div>
            </div>

            {/* Client Supplied Assets */}
            <div className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-[var(--primary)]" />
                  <span>Client Supplied Assets</span>
                </h3>
                <span className="text-neutral-400 font-mono">
                  {activeProject.assets?.length || 0} file(s)
                </span>
              </div>

              {(activeProject.assets || []).length === 0 ? (
                <p className="text-neutral-500 text-center py-4">No assets supplied.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeProject.assets?.map((asset) => (
                    <div
                      key={asset.id}
                      className="p-3 bg-[var(--background)] border border-[var(--border)] flex items-center justify-between"
                    >
                      <div className="truncate pr-2">
                        <p className="font-semibold text-white truncate">{asset.file_name}</p>
                        <p className="text-[10px] text-neutral-500 font-mono uppercase">
                          {asset.file_type} {asset.file_size ? `• ${formatFileSize(asset.file_size)}` : ""}
                        </p>
                      </div>
                      <a
                        href={asset.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 bg-neutral-800 hover:bg-[var(--primary)] text-neutral-200 hover:text-black transition shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Draft Cuts List */}
            <div className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Film className="w-4 h-4 text-[var(--primary)]" />
                  <span>Draft History</span>
                </h3>
                <span className="text-neutral-400 font-mono">
                  {activeProject.versions?.length || 0} cut(s)
                </span>
              </div>

              {(activeProject.versions || []).length === 0 ? (
                <p className="text-neutral-500 text-center py-4">No drafts uploaded yet.</p>
              ) : (
                <div className="space-y-2">
                  {activeProject.versions?.map((v) => (
                    <div
                      key={v.id}
                      className="p-3 bg-[var(--background)] border border-[var(--border)] flex items-center justify-between"
                    >
                      <div>
                        <p className="font-bold text-white">{v.version_title}</p>
                        <p className="text-[10px] text-neutral-500 font-mono">{formatDate(v.created_at)}</p>
                      </div>
                      <span className="text-xs font-mono uppercase text-[var(--primary)]">
                        {v.is_client_ready ? "Released" : "Pending QA"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Col: Timeline & Direct Admin Communications */}
          <div className="space-y-8 text-xs">
            {/* Post Update Form */}
            <form
              onSubmit={handlePostClientUpdate}
              className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4"
            >
              <div className="border-b border-[var(--border)] pb-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[var(--primary)]" />
                  <span>Post Studio Update to Client</span>
                </h3>
              </div>
              <textarea
                rows={3}
                required
                value={adminUpdateMsg}
                onChange={(e) => setAdminUpdateMsg(e.target.value)}
                placeholder="Operational message to client..."
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[var(--primary)]"
              />
              <button
                type="submit"
                className="w-full py-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-bold uppercase tracking-wider text-xs transition"
              >
                Post Update
              </button>
            </form>

            {/* Internal Notes */}
            <form
              onSubmit={handleSendInternalMsg}
              className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4"
            >
              <div className="border-b border-[var(--border)] pb-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[var(--primary)]" />
                  <span>Internal Note on Project</span>
                </h3>
              </div>
              <textarea
                rows={3}
                required
                value={internalMsg}
                onChange={(e) => setInternalMsg(e.target.value)}
                placeholder="Internal editor directive or margin note..."
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[var(--primary)]"
              />
              <button
                type="submit"
                className="w-full py-2 bg-neutral-800 hover:bg-[var(--primary)] text-white hover:text-black font-bold uppercase tracking-wider text-xs transition"
              >
                Save Internal Note
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="bg-[var(--card)] border border-[var(--border)] p-16 text-center text-xs">
          <Clock className="w-8 h-8 text-neutral-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white uppercase tracking-tight">No Projects Yet</h3>
          <p className="text-neutral-400 mt-1 max-w-sm mx-auto">
            This client has registered their account but has not submitted any video projects yet.
          </p>
        </div>
      )}
    </div>
  );
}

export default function ClientDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center text-xs text-neutral-400">
          Loading client profile...
        </div>
      }
    >
      <ClientDetailContent />
    </Suspense>
  );
}
