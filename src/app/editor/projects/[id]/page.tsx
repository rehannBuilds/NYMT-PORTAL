"use client";

import React, { useEffect, useState, useCallback, Suspense, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { optimisticallyToggleComment, replaceComment, restoreComment } from "@/lib/comment-state";
import {
  Project,
  ProjectStatus,
  ProjectUpdateType,
  ProjectVersion,
  InternalAdminMessage,
  PROJECT_STATUS_CONFIG,
} from "@/lib/types";
import { StatusBadge } from "@/components/project/StatusBadge";
import { VideoReviewPlayer } from "@/components/video/VideoReviewPlayer";
import { DraftUploadZone } from "@/components/upload/DraftUploadZone";
import { formatDate, formatFileSize } from "@/lib/utils";
import {
  Film,
  Scissors,
  CheckCircle2,
  Paperclip,
  ExternalLink,
  ChevronLeft,
  Bell,
  Lock,
  Send,
  Eye,
  Check,
  Loader2,
  AlertCircle,
  FileText,
  Clock,
  Sparkles,
} from "lucide-react";

function EditorProjectWorkspaceContent() {
  const params = useParams();
  const router = useRouter();
  const { user, role } = useAuth();
  const projectId = params?.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<ProjectVersion | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingCommentIds, setPendingCommentIds] = useState<Set<string>>(() => new Set());
  const pendingCommentIdsRef = useRef(new Set<string>());
  const [commentActionError, setCommentActionError] = useState<string | null>(null);

  // Structured Progress Update form
  const [updateTitle, setUpdateTitle] = useState("Revisions in Progress");
  const [updateType, setUpdateType] = useState<ProjectUpdateType>("revisions_in_progress");
  const [updateMessage, setUpdateMessage] = useState("");
  const [isPostingUpdate, setIsPostingUpdate] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState(false);

  // Internal Admin channel form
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
      const res = await api.project(projectId);
      const p = res.project;
      setProject(p);
      setHasOlderMessages((p.internal_messages || []).length >= 50);
      if (p.versions && p.versions.length > 0) {
        setSelectedVersion((prev) => {
          if (!prev) return p.versions[p.versions.length - 1];
          const found = p.versions.find((v) => v.id === prev.id);
          return found || p.versions[p.versions.length - 1];
        });
      } else {
        setSelectedVersion(null);
      }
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
        <p className="text-sm text-neutral-400">Loading editor workspace...</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="w-14 h-14 bg-[var(--card)] rounded-none flex items-center justify-center mx-auto mb-4 border border-[var(--border)]">
          <Scissors className="w-6 h-6 text-[var(--primary)]" />
        </div>
        <h2 className="text-2xl font-black uppercase text-white tracking-tight">Project Not Accessible</h2>
        <p className="text-neutral-400 text-sm mt-2 max-w-md mx-auto leading-relaxed">
          {error || "This project is either unassigned or assigned to another editor."}
        </p>
        <Link
          href="/editor"
          className="mt-6 inline-flex items-center gap-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black text-xs font-bold uppercase tracking-wider px-5 py-3 transition"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Assigned Pipeline</span>
        </Link>
      </div>
    );
  }

  const handleStatusChange = async (newStatus: ProjectStatus) => {
    try {
      await api.patchProject(project.id, { status: newStatus });
      await refreshProject();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleToggleResolve = async (commentId: string) => {
    if (pendingCommentIdsRef.current.has(commentId)) return;
    const previous = project.comments.find((comment) => comment.id === commentId);
    if (!previous) return;
    pendingCommentIdsRef.current.add(commentId);
    setPendingCommentIds((current) => new Set(current).add(commentId));
    setCommentActionError(null);
    setProject((current) => current ? optimisticallyToggleComment(current, commentId, user?.full_name || "Editor").project : current);
    try {
      const result = await api.toggleComment(project.id, commentId);
      setProject((current) => current ? replaceComment(current, result.comment) : current);
    } catch (err) {
      setProject((current) => current ? restoreComment(current, previous) : current);
      setCommentActionError(err instanceof Error ? err.message : "Could not update this note. Try again.");
    } finally {
      pendingCommentIdsRef.current.delete(commentId);
      setPendingCommentIds((current) => { const next = new Set(current); next.delete(commentId); return next; });
    }
  };

  const handleAddComment = async (timestampSeconds: number, timestampFormatted: string, commentText: string, requestId: string) => {
    const optimistic = {
      id: `pending-${requestId}`, client_request_id: requestId, project_id: project.id,
      version_id: selectedVersion?.id || "", user_id: user?.id || "",
      author_name: user?.full_name || "You", author_role: role || "editor",
      timestamp_seconds: Math.floor(timestampSeconds), timestamp_formatted: timestampFormatted,
      comment: commentText, is_resolved: false, created_at: new Date().toISOString(),
    };
    setProject((current) => current ? { ...current, comments: [...(current.comments || []), optimistic] } : current);
    try {
      const result = await api.addComment(project.id, {
        version_id: selectedVersion?.id || "", comment: commentText,
        timestamp_seconds: timestampSeconds, timestamp_formatted: timestampFormatted,
        client_request_id: requestId,
      });
      setProject((current) => current ? {
        ...current,
        comments: (current.comments || []).map((comment) => comment.id === optimistic.id ? result.comment : comment),
      } : current);
    } catch (error) {
      setProject((current) => current ? { ...current, comments: (current.comments || []).filter((comment) => comment.id !== optimistic.id) } : current);
      throw error;
    }
  };

  const handlePostProgressUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateMessage.trim() || isPostingUpdate) return;

    try {
      setIsPostingUpdate(true);
      await api.addUpdate(project.id, {
        title: updateTitle,
        message: updateMessage.trim(),
        update_type: updateType,
      });
      setUpdateMessage("");
      setUpdateSuccess(true);
      setTimeout(() => setUpdateSuccess(false), 3000);
      await refreshProject();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to post update");
    } finally {
      setIsPostingUpdate(false);
    }
  };

  const handleSendAdminMessage = async (e: React.FormEvent) => {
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
        sender_role: "editor", message: messageText, created_at: new Date().toISOString(),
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

  const comments = (project.comments || []).filter(
    (c) => selectedVersion && c.version_id === selectedVersion.id
  );
  const unresolvedComments = comments.filter((c) => !c.is_resolved);
  const clientAssets = project.assets || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[var(--card)] p-6 border border-[var(--border)]">
        <div className="flex items-center gap-4">
          <Link
            href="/editor"
            className="p-3 bg-[var(--background)] border border-[var(--border)] text-neutral-400 hover:text-white transition"
            title="Back to assigned list"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[var(--primary)] font-mono font-semibold uppercase tracking-[0.2em]">
                Editor Suite
              </span>
              <StatusBadge status={project.status} size="sm" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight mt-1">
              {project.title}
            </h1>
            {project.client_name && (
              <p className="text-xs text-neutral-400 mt-0.5">
                Client: <span className="text-neutral-200">{project.client_name}</span>
                {project.client_company ? ` • ${project.client_company}` : ""}
              </p>
            )}
          </div>
        </div>

        {/* Status Switcher for Editor */}
        <div className="flex items-center gap-3">
          <label className="text-xs font-mono uppercase tracking-wider text-neutral-400 hidden sm:inline">
            Status:
          </label>
          <select
            value={project.status}
            onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
            className="bg-[var(--background)] border border-[var(--border)] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[var(--primary)] uppercase font-mono tracking-wider cursor-pointer"
          >
            {project.status === "submitted" && <option value="submitted" disabled>Submitted</option>}
            {project.status === "confirmed" && <option value="confirmed" disabled>Confirmed</option>}
            <option value="in_production">In Production</option>
            <option value="awaiting_info">Awaiting Information</option>
            <option value="internal_review">Internal Review</option>
            <option value="ready_for_review">Ready for Client Review</option>
            <option value="revision_requested">Revision Requested</option>
            <option value="finalizing">Finalizing</option>
          </select>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Client Assets, Video Review, Comments & Upload Cut */}
        <div className="lg:col-span-2 space-y-8">
          {/* Section 1: Client Provided Resources & Preferences */}
          <div className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-7 space-y-5">
            <div className="border-b border-[var(--border)] pb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-[var(--primary)]" />
                <span>Client Provided Resources & Creative Brief</span>
              </h3>
              <span className="text-neutral-400 font-mono text-xs">
                {clientAssets.length} asset(s) attached
              </span>
            </div>

            {/* Supplied files */}
            {clientAssets.length === 0 ? (
              <p className="text-xs text-neutral-500 italic py-2">
                No raw asset files uploaded by the client yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {clientAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="p-3 bg-[var(--background)] border border-[var(--border)] flex items-center justify-between text-xs"
                  >
                    <div className="truncate pr-3">
                      <p className="font-semibold text-white truncate">{asset.file_name}</p>
                      <p className="text-[10px] text-neutral-500 uppercase font-mono mt-0.5">
                        {asset.file_type} {asset.file_size ? `• ${formatFileSize(asset.file_size)}` : ""}
                      </p>
                    </div>
                    <a
                      href={asset.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 bg-[var(--card)] hover:bg-[var(--primary)] text-neutral-300 hover:text-black border border-[var(--border)] transition shrink-0"
                      title="Open asset file"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ))}
              </div>
            )}

            {/* Step 3 Preferences */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border)] text-xs">
              <div className="space-y-1">
                <span className="text-neutral-400 font-mono uppercase tracking-wider text-[11px] block">
                  Preferred Font Style:
                </span>
                <p className="text-neutral-200 font-medium">
                  {project.preferred_font_style || "Standard clean typography"}
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-neutral-400 font-mono uppercase tracking-wider text-[11px] block">
                  Music Preference:
                </span>
                <p className="text-neutral-200 font-medium">
                  {project.music_preference || "Standard royalty-free track"}
                </p>
              </div>

              {project.reference_links && project.reference_links.length > 0 && (
                <div className="sm:col-span-2 space-y-1 pt-2">
                  <span className="text-neutral-400 font-mono uppercase tracking-wider text-[11px] block">
                    Reference Video Links:
                  </span>
                  <ul className="text-[var(--primary)] space-y-1">
                    {project.reference_links.map((link, i) => (
                      <li key={i}>
                        <a
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline truncate block text-xs"
                        >
                          {link}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {project.extra_preferences && (
                <div className="sm:col-span-2 space-y-1 pt-2">
                  <span className="text-neutral-400 font-mono uppercase tracking-wider text-[11px] block">
                    Extra Client Instructions:
                  </span>
                  <p className="text-neutral-300 bg-[var(--background)] p-3 border border-[var(--border)] leading-relaxed">
                    {project.extra_preferences}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Integrated Video Review & Revision Checklist */}
          {project.versions && project.versions.length > 0 && selectedVersion ? (
            <div className="space-y-6">
              <VideoReviewPlayer
                project={project}
                currentVersion={selectedVersion}
                onVersionSelect={(v) => setSelectedVersion(v)}
                onAddComment={handleAddComment}
                onToggleResolveComment={handleToggleResolve}
                pendingCommentIds={pendingCommentIds}
                currentUserRole={role || "editor"}
                currentUserName={user?.full_name || "Lead Editor"}
              />

              {/* Actionable Revisions Checklist */}
              <div className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
                  <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--primary)]" />
                    <span>Actionable Revision Checklist — {selectedVersion.version_title}</span>
                  </h3>
                  <span className="text-xs font-mono text-neutral-400">
                    {unresolvedComments.length} Open / {comments.length} Total
                  </span>
                </div>

                {commentActionError && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{commentActionError}</p>}

                {comments.length === 0 ? (
                  <p className="text-neutral-500 text-center py-6 text-xs">
                    No timestamp comments on this draft cut yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {comments.map((c) => (
                      <div
                        key={c.id}
                        className={`p-4 border flex items-start justify-between gap-4 transition ${
                          c.is_resolved
                            ? "bg-[var(--background)]/60 border-[var(--border)]/60 opacity-60"
                            : "bg-[var(--background)] border-[var(--border)]"
                        }`}
                      >
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[var(--primary)] font-bold text-xs bg-black px-2 py-0.5 border border-[var(--border)]">
                              {c.timestamp_formatted}
                            </span>
                            <span className="text-neutral-300 font-semibold text-xs">
                              {c.author_name}
                            </span>
                          </div>
                          <p className={`text-sm leading-relaxed ${c.is_resolved ? "line-through text-neutral-500" : "text-white"}`}>
                            {c.comment}
                          </p>
                        </div>

                        <button
                          onClick={() => handleToggleResolve(c.id)}
                          disabled={pendingCommentIds.has(c.id)}
                          aria-busy={pendingCommentIds.has(c.id)}
                          className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition flex items-center gap-1.5 shrink-0 disabled:cursor-wait disabled:opacity-70 ${
                            c.is_resolved
                              ? "bg-neutral-800 text-neutral-400 border border-[var(--border)]"
                              : "bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black"
                          }`}
                        >
                          {pendingCommentIds.has(c.id) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          <span>{pendingCommentIds.has(c.id) ? "Saving…" : c.is_resolved ? "Resolved" : "Mark Done"}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-[var(--card)] border border-[var(--border)] p-12 text-center text-xs">
              <Clock className="w-8 h-8 text-neutral-600 mx-auto mb-3" />
              <h3 className="text-base font-bold text-white uppercase tracking-tight">No Drafts Uploaded Yet</h3>
              <p className="text-neutral-400 text-xs mt-1 max-w-sm mx-auto">
                Drag and drop your initial edit cut into the uploader below to create Draft 1 for this project.
              </p>
            </div>
          )}

          {/* Section 3: Upload Draft Version (Drag & Drop or File Picker) */}
          <div className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-7 space-y-4">
            <div className="border-b border-[var(--border)] pb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Film className="w-4 h-4 text-[var(--primary)]" />
                  <span>Upload Draft Video Cut</span>
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Upload directly from your workstation (MP4, MOV, WEBM). Version history is automatically preserved.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">
                {(project.versions?.length || 0)} existing cut(s)
              </span>
            </div>

            <DraftUploadZone
              projectId={project.id}
              nextVersionNumber={(project.versions?.length || 0) + 1}
              onDraftUploaded={refreshProject}
              isAdmin={role === "admin"}
            />
          </div>
        </div>

        {/* Right Col: Progress Updates to Client & Private Admin Channel */}
        <div className="space-y-8">
          {/* Section 4: Post Structured Progress Update */}
          <form
            onSubmit={handlePostProgressUpdate}
            className="bg-[var(--card)] border border-[var(--border)] p-6 space-y-4 text-xs"
          >
            <div className="border-b border-[var(--border)] pb-3">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Bell className="w-4 h-4 text-[var(--primary)]" />
                <span>Post Progress Update to Client</span>
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Appears in client&apos;s project timeline feed.
              </p>
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Milestone Stage</label>
              <select
                value={updateType}
                onChange={(e) => {
                  const val = e.target.value as ProjectUpdateType;
                  setUpdateType(val);
                  if (val === "work_started") setUpdateTitle("Work Started on Project");
                  if (val === "editing_progress") setUpdateTitle("Editing in Progress");
                  if (val === "revisions_in_progress") setUpdateTitle("Revisions in Progress");
                  if (val === "ready_for_review") setUpdateTitle("Draft Ready for Review");
                  if (val === "final_uploaded") setUpdateTitle("Final Cut Rendered");
                }}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
              >
                <option value="work_started">Work Started</option>
                <option value="editing_progress">Editing in Progress</option>
                <option value="revisions_in_progress">Revisions in Progress</option>
                <option value="ready_for_review">Ready for Final Review</option>
                <option value="final_uploaded">Final Cut Uploaded</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Update Headline</label>
              <input
                type="text"
                value={updateTitle}
                onChange={(e) => setUpdateTitle(e.target.value)}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Client Note</label>
              <textarea
                rows={3}
                required
                value={updateMessage}
                onChange={(e) => setUpdateMessage(e.target.value)}
                placeholder="e.g. Rough assembly finished. Polishing audio mix now."
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white text-xs placeholder-neutral-500 focus:outline-none focus:border-[var(--primary)] leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[var(--primary)] font-semibold">
                {updateSuccess ? "✓ Update posted to client feed!" : ""}
              </span>
              <button
                type="submit"
                disabled={isPostingUpdate || !updateMessage.trim()}
                className="px-4 py-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-black text-xs font-bold uppercase tracking-wider transition"
              >
                {isPostingUpdate ? "Posting..." : "Post Update"}
              </button>
            </div>
          </form>

          {/* Section 5: Private Editor <-> Admin Communication Channel */}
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
                Private channel between editor and agency admin. Invisible to client.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {hasOlderMessages && <button type="button" onClick={() => void loadOlderMessages()} className="w-full py-2 text-xs text-[var(--primary)] hover:underline">Load earlier messages</button>}
              {(project.internal_messages || []).length === 0 ? (
                <p className="text-neutral-500 text-center py-12 text-xs">
                  No internal notes yet between Editor and Admin.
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

            <form onSubmit={handleSendAdminMessage} className="pt-3 border-t border-[var(--border)] flex gap-2 mt-auto">
              <textarea
                value={internalMsg}
                onChange={(e) => { setInternalMsg(e.target.value); setMessageRequestId(null); }}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
                rows={2}
                placeholder="Message admin Marcus..."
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

export default function EditorProjectWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center text-xs text-neutral-400">
          Loading editor workspace...
        </div>
      }
    >
      <EditorProjectWorkspaceContent />
    </Suspense>
  );
}
