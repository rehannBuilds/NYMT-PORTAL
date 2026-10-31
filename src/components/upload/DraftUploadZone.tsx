"use client";

import React, { useState, useRef, useCallback } from "react";
import { api, abortUpload } from "@/lib/api";
import { formatFileSize } from "@/lib/utils";
import {
  Upload,
  Film,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  FileVideo,
} from "lucide-react";

interface DraftUploadZoneProps {
  projectId: string;
  nextVersionNumber: number;
  onDraftUploaded: () => void;
  isAdmin?: boolean;
}

const ACCEPTED_EXTENSIONS = [".mp4", ".mov", ".webm", ".m4v"];
const MAX_BYTES = 1024 * 1024 * 1024; // 1 GB

export function DraftUploadZone({
  projectId,
  nextVersionNumber,
  onDraftUploaded,
  isAdmin = false,
}: DraftUploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [changelog, setChangelog] = useState("");
  const [isClientReady, setIsClientReady] = useState(true);

  // Upload state
  const [uploadState, setUploadState] = useState<
    "idle" | "uploading" | "success" | "error"
  >("idle");
  const [progress, setProgress] = useState(0);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const validateAndSetFile = (file: File) => {
    setErrorMessage(null);
    setUploadState("idle");

    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    const isVideo =
      file.type.startsWith("video/") || ACCEPTED_EXTENSIONS.includes(ext);

    if (!isVideo) {
      setErrorMessage(
        "Unsupported file format. Please upload an MP4, MOV, or WEBM video."
      );
      return;
    }

    if (file.size > MAX_BYTES) {
      setErrorMessage(
        `File is too large (${formatFileSize(file.size)}). Maximum upload size is 1 GB.`
      );
      return;
    }

    setSelectedFile(file);
    if (!draftTitle) {
      setDraftTitle(`Draft ${nextVersionNumber}`);
    }
  };

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        validateAndSetFile(files[0]);
      }
    },
    [nextVersionNumber, draftTitle]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      validateAndSetFile(files[0]);
    }
  };

  const handleBrowseClick = () => {
    fileInputRef.current?.click();
  };

  const handleCancelUpload = () => {
    abortUpload();
    setUploadState("idle");
    setProgress(0);
    setIsSavingDraft(false);
  };

  const handleStartUpload = async () => {
    if (!selectedFile) return;

    setUploadState("uploading");
    setProgress(0);
    setIsSavingDraft(false);
    setErrorMessage(null);

    try {
      // 1. Upload the physical video file to backend
      const uploadRes = await api.upload(
        projectId,
        selectedFile,
        "draft",
        (pct) => setProgress(pct)
      );

      // 2. Persist the draft version in database
      setIsSavingDraft(true);
      await api.addVersion(projectId, {
        version_title: draftTitle.trim() || `Draft ${nextVersionNumber}`,
        storage_key: uploadRes.storage_key,
        video_url: uploadRes.file_url,
        file_name: uploadRes.file_name,
        file_size: uploadRes.file_size,
        changelog: changelog.trim(),
        is_client_ready: isClientReady,
      });

      setUploadState("success");
      setProgress(100);

      // Reset form after short delay and notify parent
      setTimeout(() => {
        setSelectedFile(null);
        setDraftTitle("");
        setChangelog("");
        setUploadState("idle");
        setProgress(0);
        onDraftUploaded();
      }, 1500);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        setUploadState("idle");
        setProgress(0);
        return;
      }
      const msg = err instanceof Error ? err.message : "Failed to upload draft.";
      setErrorMessage(msg);
      setUploadState("error");
    }
  };

  return (
    <div className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800/80 pb-4">
        <div>
          <span className="text-[11px] font-bold tracking-widest text-[var(--primary)] uppercase">
            Video Post-Production
          </span>
          <h3 className="text-xl font-bold text-white tracking-tight flex items-center gap-2 mt-0.5">
            <Film className="w-5 h-5 text-[var(--primary)]" />
            <span>Upload New Draft Cut</span>
          </h3>
        </div>
        <div className="text-xs text-zinc-400">
          Target version:{" "}
          <span className="text-white font-bold bg-zinc-800 px-2.5 py-1 rounded-md">
            Draft {nextVersionNumber}
          </span>
        </div>
      </div>

      {/* Hidden native file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Dropzone */}
      {!selectedFile ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleBrowseClick}
          className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition duration-200 flex flex-col items-center justify-center space-y-4 ${
            isDragging
              ? "border-[var(--primary)] bg-yellow-400/5 scale-[0.99]"
              : "border-zinc-700/80 hover:border-zinc-500 bg-[var(--surface)]"
          }`}
        >
          <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-700 flex items-center justify-center shadow-inner">
            <Upload
              className={`w-8 h-8 transition ${
                isDragging ? "text-[var(--primary)] scale-110" : "text-zinc-400"
              }`}
            />
          </div>

          <div className="space-y-1.5 max-w-md">
            <p className="text-base sm:text-lg font-bold text-white tracking-tight">
              Drag and drop your video draft here, or browse files from your computer.
            </p>
            <p className="text-xs text-zinc-400">
              Supports MP4 and MOV master files (up to 1 GB).
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleBrowseClick();
            }}
            className="py-2.5 px-6 rounded-xl border-2 border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-black font-bold text-xs tracking-wider uppercase transition"
          >
            Browse files
          </button>
        </div>
      ) : (
        /* Selected file details & form */
        <div className="space-y-5 bg-[var(--surface)] border border-zinc-800 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-yellow-400/10 border border-yellow-400/30 flex items-center justify-center shrink-0">
                <FileVideo className="w-5 h-5 text-[var(--primary)]" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-zinc-400">
                  {formatFileSize(selectedFile.size)} • {selectedFile.type || "Video file"}
                </p>
              </div>
            </div>

            {uploadState !== "uploading" && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setErrorMessage(null);
                  setUploadState("idle");
                }}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
                title="Remove file"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Form fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Draft Cut Title
              </label>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={`Draft ${nextVersionNumber} — Revision Cut`}
                disabled={uploadState === "uploading"}
                className="w-full bg-[var(--input)] border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Version Changelog / Notes
              </label>
              <input
                type="text"
                value={changelog}
                onChange={(e) => setChangelog(e.target.value)}
                placeholder="e.g. Cut intro by 3 seconds, tightened b-roll pacing"
                disabled={uploadState === "uploading"}
                className="w-full bg-[var(--input)] border border-zinc-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>

          {/* Checkbox: Client Ready */}
          <div className="flex items-center gap-2.5 pt-1">
            <input
              type="checkbox"
              id="clientReadyCheck"
              checked={isClientReady}
              onChange={(e) => setIsClientReady(e.target.checked)}
              disabled={uploadState === "uploading"}
              className="w-4 h-4 rounded accent-[var(--primary)] cursor-pointer"
            />
            <label
              htmlFor="clientReadyCheck"
              className="text-xs font-medium text-zinc-300 cursor-pointer"
            >
              Make draft available for client review immediately
            </label>
          </div>

          {/* Progress Bar (during upload) */}
          {uploadState === "uploading" && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300 font-medium" aria-live="polite">
                  {isSavingDraft ? "Saving draft details..." : progress >= 100 ? "Finalizing upload..." : "Uploading video file..."}
                </span>
                <span className="text-[var(--primary)] font-bold">{progress}%</span>
              </div>
              <div
                className="w-full bg-zinc-800 rounded-full h-2.5 overflow-hidden"
                role="progressbar"
                aria-label="Video upload progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div
                  className="bg-[var(--primary)] h-full transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Success Feedback */}
          {uploadState === "success" && (
            <div className="p-3.5 rounded-xl bg-yellow-400/10 border border-yellow-400/30 text-xs text-yellow-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span>
                Draft uploaded and persisted successfully! Updating project workspace...
              </span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            {uploadState === "uploading" ? (
              <button
                type="button"
                onClick={handleCancelUpload}
                className="py-2.5 px-5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition"
              >
                Cancel Upload
              </button>
            ) : uploadState === "error" ? (
              <button
                type="button"
                onClick={handleStartUpload}
                className="py-2.5 px-6 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-bold text-xs tracking-wider uppercase transition flex items-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Upload</span>
              </button>
            ) : uploadState !== "success" ? (
              <button
                type="button"
                onClick={handleStartUpload}
                className="py-3 px-7 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-bold text-xs tracking-wider uppercase transition shadow-lg shadow-yellow-500/10 flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Draft Cut</span>
              </button>
            ) : null}
          </div>
        </div>
      )}

      {/* Error feedback */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
