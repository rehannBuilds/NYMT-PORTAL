"use client";

import React, { useEffect, useState, useCallback, Suspense, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import {
  Project,
  ProjectStatus,
  ProjectUpdateType,
  ProjectVersion,
  PROJECT_STATUS_CONFIG,
  UserProfile,
  InternalAdminMessage,
} from "@/lib/types";
import { StatusBadge } from "@/components/project/StatusBadge";
import { DraftUploadZone } from "@/components/upload/DraftUploadZone";
import { formatCurrency, formatDate, formatSecondsToTimecode } from "@/lib/utils";
import {
  Shield,
  Film,
  Lock,
  ChevronLeft,
  CheckCircle2,
  Clock,
  Eye,
  Send,
  Bell,
  Sparkles,
  Paperclip,
  Check,
  AlertCircle,
} from "lucide-react";

function AdminProjectManageContent() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const projectId = params?.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [editors, setEditors] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Financial and assignment form
  const [price, setPrice] = useState<number>(0);
  const [editorCost, setEditorCost] = useState<number>(0);
  const [assignedEditorId, setAssignedEditorId] = useState<string>("");
  const [internalNotes, setInternalNotes] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<ProjectStatus>("submitted");

  // Deliverable upload form
  const [deliverableName, setDeliverableName] = useState("");
  const [deliverableUrl, setDeliverableUrl] = useState("");
  const [isPublishingDeliverable, setIsPublishingDeliverable] = useState(false);

  // Client progress update form
  const [clientUpdateTitle, setClientUpdateTitle] = useState("Progress Update");
  const [clientUpdateType, setClientUpdateType] = useState<ProjectUpdateType>("editing_progress");
  const [clientUpdateMsg, setClientUpdateMsg] = useState("");
  const [isPostingUpdate, setIsPostingUpdate] = useState(false);

  // Internal message form (Editor <-> Admin)
  const [internalMsg, setInternalMsg] = useState("");
  const [messageRequestId, setMessageRequestId] = useState<string | null>(null);
  const [isSendingMsg, setIsSendingMsg] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const newestMessageAt = useRef("");

  useEffect(() => {
    newestMessageAt.current = (project?.internal_messages || []).reduce((newest, message) =>
      message.created_at > newest ? message.created_at : newest, newestMessageAt.current);
  }, [project?.internal_messages]);

  useEffect(() => {
    if (!projectId || !user?.id) return;
    let active = true;
    const syncMessages = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const after = newestMessageAt.current ? new Date(Date.parse(newestMessageAt.current) - 1_000).toISOString() : undefined;
        const result = await api.messages(projectId, { after });
        if (!active || result.messages.length === 0) return;
        setProject((current) => {
          if (!current) return current;
          const byId = new Map((current.internal_messages || []).map((message) => [message.id, message]));
          let changed = false;
          for (const message of result.messages) {
            if (!byId.has(message.id)) changed = true;
            byId.set(message.id, message);
          }
          if (!changed) return current;
          return { ...current, internal_messages: [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)) };
        });
      } catch { /* Keep the current conversation available while temporarily offline. */ }
    };
    const timer = window.setInterval(() => void syncMessages(), 15_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [projectId, user?.id]);

  const refreshProject = useCallback(async () => {
    if (!projectId) return;
    try {
      setError(null);
      const [projRes, usersRes] = await Promise.all([
        api.project(projectId),
        api.users().catch(() => ({ users: [] })),
      ]);
      const p = projRes.project;
      setProject(p);
      setHasOlderMessages((p.internal_messages || []).length >= 50);
      setPrice(p.price || 0);
      setEditorCost(p.editor_cost || 0);
      setAssignedEditorId(p.assigned_editor_id || "");
      setInternalNotes(p.internal_notes || "");
      setSelectedStatus(p.status);

      const allUsers = usersRes.users || [];
      setEditors(allUsers.filter((u) => u.role === "editor"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load project");
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const firstLoad = window.setTimeout(() => void refreshProject(), 0);
    return () => window.clearTimeout(firstLoad);
  }, [refreshProject]);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="w-8 h-8 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-neutral-400">Loading project configuration...</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <h2 className="text-2xl font-black uppercase text-white tracking-tight">Project Not Found</h2>
        <p className="text-neutral-400 text-sm mt-2">{error || "Unable to load the requested project."}</p>
        <Link
          href="/admin"
          className="mt-6 inline-flex items-center gap-2 bg-[var(--primary)] text-black text-xs font-bold uppercase tracking-wider px-5 py-3 transition"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Return to Dashboard</span>
        </Link>
      </div>
    );
  }

  const profit = price - editorCost;
  const marginPercent = price > 0 ? Math.round((profit / price) * 100) : 0;

  const handleSaveFinancials = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      await api.patchProject(project.id, {
        price,
        editor_cost: editorCost,
        assigned_editor_id: assignedEditorId,
        internal_notes: internalNotes,
        status: selectedStatus,
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      await refreshProject();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to save configuration");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReleaseDraft = async (versionId: string) => {
    try {
      await api.releaseVersion(project.id, versionId);
      await refreshProject();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to release draft cut");
    }
  };

  const handleAddDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverableName.trim() || !deliverableUrl.trim()) return;

    try {
      setIsPublishingDeliverable(true);
      await api.addAsset(project.id, {
        file_name: deliverableName.trim(),
        file_type: "deliverable",
        file_url: deliverableUrl.trim(),
        is_external_link: true,
      });
      await api.patchProject(project.id, { status: "delivered" });
      setDeliverableName("");
      setDeliverableUrl("");
      await refreshProject();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to publish deliverable");
    } finally {
      setIsPublishingDeliverable(false);
    }
  };

  const handlePostClientUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientUpdateMsg.trim()) return;

    try {
      setIsPostingUpdate(true);
      await api.addUpdate(project.id, {
        title: clientUpdateTitle,
        message: clientUpdateMsg.trim(),
        update_type: clientUpdateType,
      });
      setClientUpdateMsg("");
      await refreshProject();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to post client update");
    } finally {
      setIsPostingUpdate(false);
    }
  };

  const handleSendInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!internalMsg.trim() || isSendingMsg) return;

    let pendingMessageId = "";
    try {
      setIsSendingMsg(true);
      const messageText = internalMsg.trim();
      const requestId = messageRequestId || crypto.randomUUID();
      setMessageRequestId(requestId);
      const optimistic: InternalAdminMessage = {
        id: `pending-${requestId}`, client_request_id: requestId, project_id: project.id,
        sender_id: user?.id || "", sender_name: user?.full_name || "You",
        sender_role: "admin", message: messageText, created_at: new Date().toISOString(),
      };
      pendingMessageId = optimistic.id;
      setProject((current) => current ? { ...current, internal_messages: [...(current.internal_messages || []), optimistic] } : current);
      const result = await api.addMessage(project.id, messageText, requestId);
      setProject((current) => current ? {
        ...current,
        internal_messages: (current.internal_messages || []).map((item) => item.id === optimistic.id ? result.message : item)
          .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      } : current);
      newestMessageAt.current = result.message.created_at;
      setInternalMsg("");
      setMessageRequestId(null);
    } catch (err) {
      setProject((current) => current ? { ...current, internal_messages: (current.internal_messages || []).filter((item) => item.id !== pendingMessageId) } : current);
      alert(err instanceof Error ? err.message : "Failed to send internal note");
    } finally {
      setIsSendingMsg(false);
    }
  };

  const loadOlderMessages = async () => {
    const oldest = project.internal_messages?.[0];
    if (!oldest || !hasOlderMessages) return;
    try {
      const result = await api.messages(project.id, { before: oldest.created_at });
      setProject((current) => current ? {
        ...current,
        internal_messages: [...result.messages, ...(current.internal_messages || [])]
          .filter((message, index, all) => all.findIndex((item) => item.id === message.id) === index),
      } : current);
      setHasOlderMessages(result.has_more);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Could not load older messages.");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[var(--card)] p-6 border border-[var(--border)]">
        <div className="flex items-center gap-4">
          <Link
            href="/admin"
            className="p-3 bg-[var(--background)] border border-[var(--border)] text-neutral-400 hover:text-white transition"
            title="Return to admin dashboard"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[var(--primary)] font-mono font-semibold uppercase tracking-[0.2em]">
                Project Command
              </span>
              <StatusBadge status={project.status} size="sm" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight mt-1">
              {project.title}
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              Client:{" "}
              <Link
                href={`/admin/clients/${project.client_id}`}
                className="text-neutral-200 hover:text-[var(--primary)] font-semibold underline underline-offset-4"
              >
                {project.client_name}
              </Link>{" "}
              ({project.client_email})
            </p>
          </div>
        </div>

        <Link
          href={`/projects/${project.id}`}
          className="flex items-center gap-2 px-4 py-2.5 bg-[var(--background)] border border-[var(--border)] hover:border-[var(--primary)] text-neutral-200 hover:text-[var(--primary)] text-xs font-bold uppercase tracking-wider transition"
        >
          <Eye className="w-4 h-4 text-[var(--primary)]" />
          <span>Client View &rarr;</span>
        </Link>
      </div>

      {/* Main Admin Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Financials, Reassign Editor, Drafts, Deliverables */}
        <div className="lg:col-span-2 space-y-8">
          {/* Section 1: Financials & Editor Assignment Form */}
          <form
            onSubmit={handleSaveFinancials}
            className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-7 space-y-5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[var(--primary)]" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Operations & Production Assignment
                </h3>
              </div>
              <span className="text-[10px] bg-neutral-900 border border-[var(--border)] text-neutral-400 px-2.5 py-0.5 font-mono uppercase tracking-wider">
                Admin Studio Only
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="block text-neutral-300 font-semibold">Client Invoiced ($)</label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-neutral-300 font-semibold">Editor Payout ($)</label>
                <input
                  type="number"
                  value={editorCost}
                  onChange={(e) => setEditorCost(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="bg-[var(--background)] p-3 border border-[var(--border)] flex flex-col justify-center">
                <span className="text-[10px] font-mono uppercase text-neutral-400">Agency Margin:</span>
                <p className="text-base font-bold text-[var(--primary)] mt-0.5 font-mono">
                  {formatCurrency(profit)} ({marginPercent}%)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-neutral-300 font-semibold">
                  Assign Lead Editor
                </label>
                <select
                  value={assignedEditorId}
                  onChange={(e) => setAssignedEditorId(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)] font-mono"
                >
                  <option value="">— Unassigned (Available in Pool) —</option>
                  {editors.map((ed) => (
                    <option key={ed.id} value={ed.id}>
                      {ed.full_name} ({ed.email})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-neutral-500 mt-1">
                  When assigned, this project appears immediately in that editor&apos;s personal workspace.
                </p>
              </div>

              <div className="space-y-1">
                <label className="block text-neutral-300 font-semibold">Project Pipeline Status</label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value as ProjectStatus)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)] font-mono uppercase"
                >
                  {Object.entries(PROJECT_STATUS_CONFIG).map(([key, cfg]) => (
                    <option key={key} value={key}>
                      {cfg.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">
                Internal Studio Notes (Hidden from Client)
              </label>
              <textarea
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Internal directives, editor instructions, margin requirements..."
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)] leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[var(--primary)] font-semibold">
                {saveSuccess ? "✓ Settings and assignment updated!" : ""}
              </span>
              <button
                type="submit"
                disabled={isSaving}
                className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-black font-bold uppercase tracking-wider text-xs px-5 py-2.5 transition"
              >
                {isSaving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </form>

          {/* Section 2: Draft Cuts & Supervisor QA Release Gate */}
          <div className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-7 space-y-5 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Film className="w-4 h-4 text-[var(--primary)]" />
                <span>Draft Cuts & Client QA Release Gate</span>
              </h3>
              <span className="text-xs font-mono text-neutral-400">
                {project.versions?.length || 0} cut(s)
              </span>
            </div>

            <div className="space-y-3">
              {(project.versions || []).length === 0 ? (
                <p className="text-neutral-500 text-center py-6 text-xs">No draft cuts uploaded yet.</p>
              ) : (
                (project.versions || []).map((ver) => (
                  <div
                    key={ver.id}
                    className="p-4 bg-[var(--background)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <p className="font-bold text-white text-sm">{ver.version_title}</p>
                        <span className="text-xs text-neutral-400 font-mono">
                          {formatSecondsToTimecode(ver.duration_seconds)}
                        </span>
                      </div>
                      {ver.changelog && (
                        <p className="text-xs text-neutral-400 italic mt-1">&quot;{ver.changelog}&quot;</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {ver.is_client_ready ? (
                        <span className="text-xs font-mono uppercase tracking-wider text-black bg-[var(--primary)] px-3 py-1 font-bold">
                          Released to Client
                        </span>
                      ) : (
                        <button
                          onClick={() => handleReleaseDraft(ver.id)}
                          className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-bold uppercase tracking-wider text-xs px-4 py-2 transition flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Approve & Release</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Direct Workstation Video Upload */}
            <div className="border-t border-[var(--border)] pt-4 space-y-3">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Upload New Draft Cut
              </h4>
              <DraftUploadZone
                projectId={project.id}
                nextVersionNumber={(project.versions?.length || 0) + 1}
                onDraftUploaded={refreshProject}
                isAdmin={true}
              />
            </div>
          </div>

          {/* Section 3: Final Deliverable Publisher */}
          <form
            onSubmit={handleAddDeliverable}
            className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
              <Sparkles className="w-4 h-4 text-[var(--primary)]" />
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Publish Master Deliverable Package
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-neutral-300 font-semibold">Deliverable File Name</label>
                <input
                  type="text"
                  required
                  value={deliverableName}
                  onChange={(e) => setDeliverableName(e.target.value)}
                  placeholder="Master_Final_4K_ProRes.mov"
                  className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-neutral-300 font-semibold">Download URL / Storage Key</label>
                <input
                  type="url"
                  required
                  value={deliverableUrl}
                  onChange={(e) => setDeliverableUrl(e.target.value)}
                  placeholder="https://... secure download link"
                  className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isPublishingDeliverable}
                className="bg-white hover:bg-[var(--primary)] text-black font-bold uppercase tracking-wider text-xs px-5 py-2.5 transition"
              >
                {isPublishingDeliverable ? "Publishing..." : "Publish Final Master to Client"}
              </button>
            </div>
          </form>
        </div>

        {/* Right Col: Timeline Updates & Private Editor Channel */}
        <div className="space-y-8">
          {/* Section 4: Post Progress Update */}
          <form
            onSubmit={handlePostClientUpdate}
            className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4 text-xs"
          >
            <div className="border-b border-[var(--border)] pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Bell className="w-4 h-4 text-[var(--primary)]" />
                <span>Post Update to Client Feed</span>
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Appears in the client&apos;s project activity log.
              </p>
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Milestone</label>
              <select
                value={clientUpdateType}
                onChange={(e) => setClientUpdateType(e.target.value as ProjectUpdateType)}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
              >
                <option value="work_started">Work Started</option>
                <option value="editing_progress">Editing in Progress</option>
                <option value="revisions_in_progress">Revisions in Progress</option>
                <option value="ready_for_review">Ready for Review</option>
                <option value="final_uploaded">Final Cut Uploaded</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Headline</label>
              <input
                type="text"
                value={clientUpdateTitle}
                onChange={(e) => setClientUpdateTitle(e.target.value)}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Message</label>
              <textarea
                rows={3}
                required
                value={clientUpdateMsg}
                onChange={(e) => setClientUpdateMsg(e.target.value)}
                placeholder="Client message..."
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[var(--primary)] leading-relaxed"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isPostingUpdate || !clientUpdateMsg.trim()}
                className="px-4 py-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-black text-xs font-bold uppercase tracking-wider transition"
              >
                {isPostingUpdate ? "Posting..." : "Post Update"}
              </button>
            </div>
          </form>

          {/* Section 5: Private Internal Channel */}
          <div className="bg-[var(--card)] border border-[var(--border)] p-6 flex flex-col h-[480px] text-xs">
            <div className="border-b border-[var(--border)] pb-3 mb-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[var(--primary)]" />
                  <span>Editor & Admin Channel</span>
                </h3>
                <span className="text-[10px] bg-neutral-900 border border-[var(--border)] text-neutral-400 px-2 py-0.5 font-mono uppercase tracking-wider">
                  Internal Only
                </span>
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Private internal notes between Studio Director and assigned Editor.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {hasOlderMessages && <button type="button" onClick={() => void loadOlderMessages()} className="w-full py-2 text-xs text-[var(--primary)] hover:underline">Load earlier messages</button>}
              {(project.internal_messages || []).length === 0 ? (
                <p className="text-neutral-500 text-center py-12 text-xs">
                  No internal notes recorded yet.
                </p>
              ) : (
                project.internal_messages.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 bg-[var(--background)] border border-[var(--border)] space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span className="font-semibold text-white">{m.sender_name}</span>
                      <span className="font-mono">{formatDate(m.created_at)}</span>
                    </div>
                    <p className="text-neutral-300 text-xs leading-relaxed">{m.message}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendInternalNote} className="pt-3 border-t border-[var(--border)] flex gap-2 mt-auto">
              <textarea
                value={internalMsg}
                onChange={(e) => { setInternalMsg(e.target.value); setMessageRequestId(null); }}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
                rows={2}
                placeholder="Message editor..."
                className="flex-1 resize-none bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[var(--primary)]"
              />
              <button
                type="submit"
                disabled={!internalMsg.trim() || isSendingMsg}
                className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-black p-2.5 transition"
                title="Send note"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminProjectManagePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center text-xs text-neutral-400">
          Loading project management workspace...
        </div>
      }
    >
      <AdminProjectManageContent />
    </Suspense>
  );
}
