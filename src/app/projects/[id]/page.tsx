"use client";

import React, { useEffect, useState, Suspense, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import {
  Project,
  ProjectVersion,
  ProjectAsset,
} from "@/lib/types";
import { StatusBadge } from "@/components/project/StatusBadge";
import { MilestoneProgress } from "@/components/project/MilestoneProgress";
import { VideoReviewPlayer } from "@/components/video/VideoReviewPlayer";
import { formatDate, formatFileSize } from "@/lib/utils";
import {
  Film,
  Download,
  Upload,
  FileText,
  Clock,
  ChevronLeft,
  ExternalLink,
  Paperclip,
  Share2,
  Bell,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";
import confetti from "canvas-confetti";

function ProjectWorkspaceContent() {
  const params = useParams();
  const router = useRouter();
  const { user, role } = useAuth();
  const projectId = params?.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<ProjectVersion | null>(null);
  const [activeTab, setActiveTab] = useState<"review" | "updates" | "deliverables" | "assets" | "brief">("review");
  const [isCopied, setIsCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // New asset attachment modal
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [newAssetName, setNewAssetName] = useState("");
  const [newAssetType, setNewAssetType] = useState<ProjectAsset["file_type"]>("voiceover");
  const [newAssetUrl, setNewAssetUrl] = useState("");

  const refreshProject = useCallback(async () => {
    if (!projectId) return;
    try {
      const res = await api.project(projectId);
      if (res.project) {
        setProject(res.project);
        const readyVersions = (res.project.versions || []).filter((v) => v.is_client_ready);
        setSelectedVersion((previous) => previous
          ? readyVersions.find((v) => v.id === previous.id) || readyVersions[readyVersions.length - 1] || null
          : readyVersions[readyVersions.length - 1] || null);
      }
    } catch (err) {
      console.error("Failed to fetch project:", err);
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
      <div className="min-h-[70vh] flex items-center justify-center text-zinc-400 text-sm gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" />
        <span>Loading project review suite...</span>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <div className="w-14 h-14 bg-zinc-900 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-zinc-800">
          <Film className="w-7 h-7 text-[var(--primary)]" />
        </div>
        <h2 className="text-xl font-bold text-white">Project Not Found</h2>
        <p className="text-zinc-400 text-sm mt-1 max-w-sm mx-auto">
          This project does not exist or your account is not authorized to access it.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex items-center gap-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded-xl transition"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    );
  }

  const handleAddComment = async (
    timestampSeconds: number,
    timecode: string,
    commentText: string,
    requestId: string
  ) => {
    if (!selectedVersion) return;
    const optimisticComment = {
      id: `pending-${requestId}`,
      client_request_id: requestId,
      project_id: project.id,
      version_id: selectedVersion.id,
      user_id: user?.id || "",
      author_name: user?.full_name || "You",
      author_role: user?.role || "client",
      author_avatar: user?.avatar_url,
      timestamp_seconds: Math.floor(timestampSeconds),
      timestamp_formatted: timecode,
      comment: commentText,
      is_resolved: false,
      created_at: new Date().toISOString(),
    };
    setProject((current) => current ? { ...current, comments: [...(current.comments || []), optimisticComment] } : current);
    try {
      const result = await api.addComment(project.id, {
        version_id: selectedVersion.id,
        comment: commentText,
        timestamp_seconds: timestampSeconds,
        timestamp_formatted: timecode,
        client_request_id: requestId,
      });
      setProject((current) => current ? {
        ...current,
        comments: (current.comments || []).map((comment) => comment.id === optimisticComment.id ? result.comment : comment),
        status: current.status === "ready_for_review" ? "revision_requested" : current.status,
      } : current);
    } catch (err) {
      console.error("Failed to add comment:", err);
      setProject((current) => current ? { ...current, comments: (current.comments || []).filter((comment) => comment.id !== optimisticComment.id) } : current);
      throw err;
    }
  };

  const handleToggleResolveComment = async (commentId: string) => {
    try {
      await api.toggleComment(project.id, commentId);
      await refreshProject();
    } catch (err) {
      console.error("Failed to toggle comment:", err);
    }
  };

  const handleApproveVersion = async () => {
    if (!selectedVersion?.id) return;
    try {
      await api.approveVersion(project.id, selectedVersion.id);
      await refreshProject();
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.5 },
      });
    } catch (err) {
      console.error("Failed to approve version:", err);
    }
  };

  const handleRequestRevision = async () => {
    try {
      await api.patchProject(project.id, { status: "revision_requested" });
      await refreshProject();
    } catch (err) {
      console.error("Failed to request revision:", err);
    }
  };

  const handleAddAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAssetName.trim() || !newAssetUrl.trim()) return;

    try {
      await api.addAsset(project.id, {
        file_name: newAssetName.trim(),
        file_type: newAssetType,
        file_url: newAssetUrl.trim(),
        is_external_link: true,
      });

      setNewAssetName("");
      setNewAssetUrl("");
      setIsUploadModalOpen(false);
      await refreshProject();
    } catch (err) {
      console.error("Failed to add asset:", err);
    }
  };

  const handleShareLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const deliverables = (project.assets || []).filter((a) => a.file_type === "deliverable");
  const sourceAssets = (project.assets || []).filter((a) => a.file_type !== "deliverable");
  const clientReadyVersions = (project.versions || []).filter((v) => v.is_client_ready);
  const updates = project.updates || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full space-y-7">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="p-2.5 rounded-xl bg-[var(--card)] border border-zinc-800 text-zinc-400 hover:text-white transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold text-[var(--primary)] tracking-wider uppercase">
                {project.video_type.replace(/_/g, " ")} • {project.aspect_ratio}
              </span>
              <StatusBadge status={project.status} size="sm" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
              {project.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleShareLink}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--card)] hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-bold transition"
          >
            <Share2 className="w-4 h-4 text-[var(--primary)]" />
            <span>{isCopied ? "Link Copied" : "Share Review Room"}</span>
          </button>
        </div>
      </div>

      {/* Production Milestone Timeline */}
      <MilestoneProgress status={project.status} />

      {/* Navigation Tabs (Strictly Client Portal Tabs - No Chat!) */}
      <div className="flex items-center gap-2 border-b border-zinc-800 overflow-x-auto pb-1 text-xs font-bold uppercase tracking-wider">
        <button
          onClick={() => setActiveTab("review")}
          className={`flex items-center gap-2 px-4 py-3 rounded-t-xl transition border-b-2 ${
            activeTab === "review"
              ? "border-[var(--primary)] text-[var(--primary)] bg-zinc-900/60"
              : "border-transparent text-zinc-400 hover:text-white"
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Draft Review ({clientReadyVersions.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("updates")}
          className={`flex items-center gap-2 px-4 py-3 rounded-t-xl transition border-b-2 ${
            activeTab === "updates"
              ? "border-[var(--primary)] text-[var(--primary)] bg-zinc-900/60"
              : "border-transparent text-zinc-400 hover:text-white"
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>Project Updates ({updates.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("deliverables")}
          className={`flex items-center gap-2 px-4 py-3 rounded-t-xl transition border-b-2 ${
            activeTab === "deliverables"
              ? "border-[var(--primary)] text-[var(--primary)] bg-zinc-900/60"
              : "border-transparent text-zinc-400 hover:text-white"
          }`}
        >
          <Download className="w-4 h-4" />
          <span>Final Deliverables ({deliverables.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("assets")}
          className={`flex items-center gap-2 px-4 py-3 rounded-t-xl transition border-b-2 ${
            activeTab === "assets"
              ? "border-[var(--primary)] text-[var(--primary)] bg-zinc-900/60"
              : "border-transparent text-zinc-400 hover:text-white"
          }`}
        >
          <Paperclip className="w-4 h-4" />
          <span>Source Assets ({sourceAssets.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("brief")}
          className={`flex items-center gap-2 px-4 py-3 rounded-t-xl transition border-b-2 ${
            activeTab === "brief"
              ? "border-[var(--primary)] text-[var(--primary)] bg-zinc-900/60"
              : "border-transparent text-zinc-400 hover:text-white"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Project Brief</span>
        </button>
      </div>

      {/* TAB 1: DRAFT REVIEW & TIMESTAMP COMMENTS */}
      {activeTab === "review" && (
        <div>
          {clientReadyVersions.length === 0 ? (
            <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-12 text-center max-w-lg mx-auto space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-yellow-400/10 border border-yellow-400/20 flex items-center justify-center mx-auto text-[var(--primary)]">
                <Clock className="w-7 h-7 animate-pulse" />
              </div>
              <h3 className="text-lg font-bold text-white">First Draft in Production</h3>
              <p className="text-zinc-400 text-sm leading-relaxed">
                Your assigned video editor is currently cutting your footage and synchronizing assets.
                Once uploaded, Draft 1 will be available right here for frame-accurate review and timestamped feedback.
              </p>
            </div>
          ) : selectedVersion ? (
            <VideoReviewPlayer
              project={project}
              currentVersion={selectedVersion}
              onVersionSelect={(v) => setSelectedVersion(v)}
              onAddComment={handleAddComment}
              onToggleResolveComment={handleToggleResolveComment}
              onApproveVersion={handleApproveVersion}
              onRequestRevision={handleRequestRevision}
              currentUserRole={role || "client"}
              currentUserName={user?.full_name || "Client"}
            />
          ) : null}
        </div>
      )}

      {/* TAB 2: PROJECT UPDATES (Progress Notifications from Editor/Admin) */}
      {activeTab === "updates" && (
        <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-7 space-y-6">
          <div className="border-b border-zinc-800 pb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-[var(--primary)]" />
              <span>Project Updates & Production Progress</span>
            </h3>
            <p className="text-zinc-400 text-xs mt-1">
              Official status transitions, editing milestones, and draft notifications posted by the production team.
            </p>
          </div>

          <div className="space-y-3">
            {updates.length === 0 ? (
              <p className="text-zinc-500 text-sm text-center py-10">No progress updates posted yet.</p>
            ) : (
              [...updates].reverse().map((upd) => (
                <div
                  key={upd.id}
                  className="p-5 rounded-xl bg-[var(--input)] border border-zinc-800 space-y-2 text-sm"
                >
                  <div className="flex items-center justify-between text-zinc-400">
                    <span className="font-bold text-white text-sm">{upd.title}</span>
                    <span className="text-xs">{formatDate(upd.created_at)}</span>
                  </div>
                  <p className="text-zinc-300 leading-relaxed text-sm">{upd.message}</p>
                  <div className="text-xs text-[var(--primary)] font-mono font-semibold pt-1">
                    Posted by {upd.author_name} ({upd.author_role.toUpperCase()})
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MASTER DELIVERABLES */}
      {activeTab === "deliverables" && (
        <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-7 space-y-6">
          <div className="border-b border-zinc-800 pb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Download className="w-5 h-5 text-[var(--primary)]" />
              <span>Final Master Deliverables</span>
            </h3>
            <p className="text-zinc-400 text-xs mt-1">
              Download final video masters, ProRes packages, SRT subtitles, and thumbnail graphics.
            </p>
          </div>

          {deliverables.length === 0 ? (
            <div className="border border-dashed border-zinc-800 rounded-2xl p-10 text-center text-zinc-500 text-sm">
              <Clock className="w-8 h-8 text-[var(--primary)] mx-auto mb-2 opacity-60" />
              <p className="text-zinc-200 font-bold">Final Deliverables Pending</p>
              <p className="text-zinc-500 text-xs mt-1">
                Once the final draft is approved, master video renders and SRT files will appear here for download.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {deliverables.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-[var(--input)] border border-zinc-800 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="flex items-center gap-3 truncate">
                    <Film className="w-5 h-5 text-[var(--primary)] shrink-0" />
                    <div className="truncate">
                      <p className="font-bold text-white truncate">{item.file_name}</p>
                      <p className="text-xs text-zinc-500">
                        {item.file_size ? formatFileSize(item.file_size) : "Master Render"}
                      </p>
                    </div>
                  </div>

                  <a
                    href={item.file_url}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-extrabold text-xs uppercase tracking-wider flex items-center gap-1.5 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download</span>
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SOURCE ASSETS */}
      {activeTab === "assets" && (
        <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-7 space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Paperclip className="w-5 h-5 text-[var(--primary)]" />
                <span>Submitted Project Assets</span>
              </h3>
              <p className="text-zinc-400 text-xs mt-1">
                Voiceover audio, raw footage folders, brand kit assets, and documents.
              </p>
            </div>

            <button
              onClick={() => setIsUploadModalOpen(true)}
              className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-xl flex items-center gap-1.5 transition"
            >
              <Upload className="w-4 h-4" />
              <span>Attach File</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sourceAssets.map((asset) => (
              <div
                key={asset.id}
                className="p-4 rounded-xl bg-[var(--input)] border border-zinc-800 flex items-center justify-between gap-4 text-sm"
              >
                <div className="flex items-center gap-3 truncate">
                  <Paperclip className="w-5 h-5 text-[var(--primary)] shrink-0" />
                  <div className="truncate">
                    <p className="font-bold text-white truncate">{asset.file_name}</p>
                    <p className="text-xs text-zinc-500 uppercase">
                      {asset.file_type} {asset.file_size ? `• ${formatFileSize(asset.file_size)}` : ""}
                    </p>
                  </div>
                </div>

                <a
                  href={asset.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white transition border border-zinc-800"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: PROJECT SPECIFICATIONS (Creative Brief) */}
      {activeTab === "brief" && (
        <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-7 space-y-6 text-sm">
          <div className="border-b border-zinc-800 pb-4">
            <h3 className="text-base font-bold text-white">Project Specifications & Preferences</h3>
            <p className="text-zinc-400 text-xs mt-1">
              Client-provided creative directions and specifications supplied at submission.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <span className="text-zinc-500 block text-xs font-bold uppercase tracking-wider">Format & Aspect Ratio:</span>
                <p className="text-white capitalize mt-1 font-semibold">
                  {project.video_type.replace(/_/g, " ")} • {project.aspect_ratio} ({project.target_duration})
                </p>
              </div>

              <div>
                <span className="text-zinc-500 block text-xs font-bold uppercase tracking-wider">Preferred Font Style:</span>
                <p className="text-white mt-1 font-semibold">
                  {project.preferred_font_style || "Standard clean typography"}
                </p>
              </div>

              <div>
                <span className="text-zinc-500 block text-xs font-bold uppercase tracking-wider">Music Preference:</span>
                <p className="text-white mt-1 font-semibold">
                  {project.music_preference || "Standard royalty-free track"}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {project.reference_links && project.reference_links.length > 0 && (
                <div>
                  <span className="text-zinc-500 block text-xs font-bold uppercase tracking-wider">Reference Video Inspiration:</span>
                  <ul className="space-y-1 mt-1 text-[var(--primary)]">
                    {project.reference_links.map((link, i) => (
                      <li key={i} className="truncate">
                        <a href={link} target="_blank" rel="noreferrer" className="hover:underline">
                          {link}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <span className="text-zinc-500 block text-xs font-bold uppercase tracking-wider">Extra Instructions:</span>
                <p className="text-zinc-300 mt-1 leading-relaxed bg-[var(--input)] p-3.5 rounded-xl border border-zinc-800 text-xs">
                  {project.extra_preferences || project.additional_notes || "None provided."}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal for adding additional asset */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 ">
          <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-6 max-w-md w-full space-y-5 text-sm">
            <h3 className="text-base font-bold text-white">Attach Additional Asset</h3>
            <form onSubmit={handleAddAssetSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1.5">File Name</label>
                <input
                  type="text"
                  required
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  placeholder="e.g. Revised_Voiceover.wav"
                  className="w-full bg-[var(--input)] border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1.5">Asset Category</label>
                <select
                  value={newAssetType}
                  onChange={(e) => setNewAssetType(e.target.value as ProjectAsset["file_type"])}
                  className="w-full bg-[var(--input)] border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary)]"
                >
                  <option value="voiceover">Voiceover Audio</option>
                  <option value="footage">Raw Footage / Clip</option>
                  <option value="logo">Logo / Brand Asset</option>
                  <option value="script">Script / Document</option>
                  <option value="other">Other Asset</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-1.5">File URL / Cloud Link</label>
                <input
                  type="url"
                  required
                  value={newAssetUrl}
                  onChange={(e) => setNewAssetUrl(e.target.value)}
                  placeholder="https://drive.google.com/... or media link"
                  className="w-full bg-[var(--input)] border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 text-zinc-400 hover:text-white text-xs font-bold uppercase transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-extrabold text-xs uppercase tracking-wider transition"
                >
                  Attach File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProjectWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center bg-[var(--background)] text-xs text-zinc-400">
          Loading project workspace...
        </div>
      }
    >
      <ProjectWorkspaceContent />
    </Suspense>
  );
}
