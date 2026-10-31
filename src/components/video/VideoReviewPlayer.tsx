"use client";

import React, { memo, useCallback, useMemo, useRef, useState, useEffect } from "react";
import {
  Project,
  ProjectVersion,
  FeedbackComment,
  UserRole,
} from "@/lib/types";
import {
  formatSecondsToTimecode,
} from "@/lib/utils";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize2,
  MessageSquarePlus,
  CheckCircle2,
  Clock,
  Send,
  Check,
  Film,
  Download,
} from "lucide-react";
import confetti from "canvas-confetti";

const VideoTimeline = memo(function VideoTimeline({
  videoRef,
  versionId,
  duration,
  comments,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  versionId: string;
  duration: number;
  comments: FeedbackComment[];
}) {
  const [playhead, setPlayhead] = useState(0);
  const [hoveredComment, setHoveredComment] = useState<FeedbackComment | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const syncPlayhead = () => setPlayhead(video.currentTime || 0);
    video.addEventListener("timeupdate", syncPlayhead, { passive: true });
    video.addEventListener("seeking", syncPlayhead, { passive: true });
    syncPlayhead();
    return () => {
      video.removeEventListener("timeupdate", syncPlayhead);
      video.removeEventListener("seeking", syncPlayhead);
    };
  }, [videoRef, versionId]);

  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(duration || seconds, seconds));
    setPlayhead(video.currentTime);
  };

  return (
    <div className="timeline-track relative flex w-full items-center">
      {comments.map((comment) => {
        const left = (comment.timestamp_seconds / (duration || 1)) * 100;
        return (
          <button
            type="button"
            key={comment.id}
            onClick={(event) => { event.stopPropagation(); seek(comment.timestamp_seconds); }}
            onMouseEnter={() => setHoveredComment(comment)}
            onMouseLeave={() => setHoveredComment(null)}
            aria-label={`Jump to comment at ${comment.timestamp_formatted}`}
            className={`absolute top-1/2 z-20 h-2.5 w-2.5 -translate-y-1/2 rounded-full transition-transform hover:scale-150 ${comment.is_resolved ? "bg-emerald-400 ring-2 ring-emerald-500/40" : "bg-[var(--primary)] ring-2 ring-sky-400/50"}`}
            style={{ left: `${Math.min(99, Math.max(1, left))}%` }}
          />
        );
      })}
      <input
        type="range"
        min={0}
        max={duration || 100}
        step={0.1}
        value={Math.min(playhead, duration || playhead)}
        onChange={(event) => seek(parseFloat(event.target.value))}
        aria-label="Seek video"
        className="relative z-10 h-2 w-full touch-pan-x cursor-pointer appearance-none rounded-lg bg-slate-700 accent-[var(--primary)]"
      />
      {hoveredComment && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 shadow-lg">
          <span className="mr-1 font-semibold text-[var(--primary)]">{hoveredComment.timestamp_formatted}</span>
          <span>{hoveredComment.comment.slice(0, 30)}...</span>
        </div>
      )}
    </div>
  );
});

interface VideoReviewPlayerProps {
  project: Project;
  currentVersion: ProjectVersion;
  onVersionSelect: (version: ProjectVersion) => void;
  onAddComment: (
    timestampSeconds: number,
    timecode: string,
    commentText: string,
    clientRequestId: string
  ) => Promise<void>;
  onToggleResolveComment: (commentId: string) => Promise<void>;
  pendingCommentIds?: Set<string>;
  onApproveVersion?: () => void;
  onRequestRevision?: () => void;
  currentUserRole: UserRole;
  currentUserName: string;
}

export function VideoReviewPlayer({
  project,
  currentVersion,
  onVersionSelect,
  onAddComment,
  onToggleResolveComment,
  pendingCommentIds = new Set(),
  onApproveVersion,
  onRequestRevision,
  currentUserRole,
  currentUserName,
}: VideoReviewPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentTimeRef = useRef(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(currentVersion.duration_seconds || 60);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [commentText, setCommentText] = useState("");
  const [commentTimestamp, setCommentTimestamp] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState<"all" | "unresolved" | "resolved">("all");
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentRequestId, setCommentRequestId] = useState<string | null>(null);

  // Reset the native media element whenever a different draft is selected.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
    setIsPlaying(false);
    currentTimeRef.current = 0;
    setCurrentTime(0);
    setDuration(currentVersion.duration_seconds || 60);
    setCommentTimestamp(null);
    setCommentRequestId(null);
  }, [currentVersion.id, currentVersion.video_url, currentVersion.duration_seconds]);

  // Filter comments for current version
  const versionComments = useMemo(
    () => (project.comments || []).filter((comment) => comment.version_id === currentVersion.id),
    [project.comments, currentVersion.id]
  );

  const filteredComments = useMemo(() => versionComments.filter((comment) => {
    if (activeFilter === "unresolved") return !comment.is_resolved;
    if (activeFilter === "resolved") return comment.is_resolved;
    return true;
  }), [versionComments, activeFilter]);

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration || currentVersion.duration_seconds || 60);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const time = videoRef.current.currentTime;
      currentTimeRef.current = time;
      setCurrentTime((previous) => Math.floor(previous) === Math.floor(time) ? previous : time);
    }
  };

  const togglePlay = useCallback(async () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      try {
        await videoRef.current.play();
      } catch {
        setIsPlaying(false);
      }
    }
  }, [isPlaying]);

  const seekTo = useCallback((seconds: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = seconds;
    currentTimeRef.current = seconds;
    setCurrentTime(seconds);
  }, []);

  const jumpRelative = useCallback((delta: number) => {
    if (!videoRef.current) return;
    const target = Math.max(0, Math.min(duration, videoRef.current.currentTime + delta));
    seekTo(target);
  }, [duration, seekTo]);

  const handleSpeedChange = (speed: number) => {
    setPlaybackRate(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current.requestFullscreen();
    }
  };

  const handleCaptureTimestamp = () => {
    const time = Math.floor(currentTimeRef.current);
    setCommentTimestamp(time);
    if (videoRef.current && isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || isSubmittingComment) return;

    const targetSec = commentTimestamp !== null ? commentTimestamp : Math.floor(currentTimeRef.current);
    const code = formatSecondsToTimecode(targetSec);
    setIsSubmittingComment(true);
    setCommentError(null);
    const requestId = commentRequestId || crypto.randomUUID();
    setCommentRequestId(requestId);
    try {
      await onAddComment(targetSec, code, commentText.trim(), requestId);
      setCommentText("");
      setCommentTimestamp(null);
      setCommentRequestId(null);
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : "Comment could not be sent. Your note is still here.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleApprove = () => {
    confetti({
      particleCount: 80,
      spread: 60,
      origin: { y: 0.6 },
    });
    if (onApproveVersion) {
      onApproveVersion();
    }
  };

  // Spacebar and Arrow key controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        jumpRelative(-5);
    } else if (e.code === "ArrowRight") {
        e.preventDefault();
        jumpRelative(5);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, jumpRelative]);

  const isVertical = project.aspect_ratio === "9:16";

  return (
    <div className="space-y-5">
      {/* Top Header: Draft Version Selector & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-raised)] p-3.5 rounded-xl border border-slate-800">
        <div className="flex items-center gap-2.5">
          <Film className="w-4 h-4 text-[var(--primary)]" />
          <span className="text-xs font-semibold text-slate-300">Draft Versions:</span>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {project.versions.map((ver) => (
              <button
                key={ver.id}
                onClick={() => onVersionSelect(ver)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                  currentVersion.id === ver.id
                    ? "bg-[var(--primary)] text-black font-bold shadow-sm"
                    : "bg-[var(--surface-raised)] text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800"
                }`}
              >
                <span>{ver.version_title}</span>
                {ver.is_final_deliverable && (
                  <span className="bg-emerald-500/20 text-emerald-300 text-[10px] px-1.5 py-0.2 rounded font-semibold">
                    Final
                  </span>
                )}
                {!ver.is_client_ready && (
                  <span className="bg-amber-500/20 text-amber-300 text-[10px] px-1.5 py-0.2 rounded font-semibold">
                    Internal QA
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Approval or Download Actions */}
        <div className="flex items-center gap-2">
          {currentUserRole === "client" && project.status === "ready_for_review" && (
            <>
              {onRequestRevision && (
                <button
                  onClick={onRequestRevision}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition"
                >
                  Request Revisions
                </button>
              )}
              {onApproveVersion && currentVersion.is_final_deliverable && (
                <button
                  onClick={handleApprove}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve Final Version</span>
                </button>
              )}
            </>
          )}

          {currentVersion.is_final_deliverable && (
            <a
              href={currentVersion.video_url}
              download
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Download className="w-4 h-4" />
              <span>Download Deliverable</span>
            </a>
          )}
        </div>
      </div>

      {/* Main Grid: Left Video Player, Right Timestamped Comments */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column: Video Player */}
        <div className="lg:col-span-2 space-y-2.5">
          <div
            ref={containerRef}
            className="relative bg-black rounded-2xl overflow-hidden border border-slate-800 flex flex-col justify-center items-center group"
            style={{
              minHeight: isVertical ? "500px" : "380px",
            }}
          >
            {/* HTML5 Video Element */}
            <video
              key={currentVersion.id}
              ref={videoRef}
              src={currentVersion.video_url}
              className={`w-full max-h-[65vh] object-contain cursor-pointer ${
                isVertical ? "max-w-xs mx-auto" : ""
              }`}
              onClick={togglePlay}
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={handleTimeUpdate}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              playsInline
            />

            {/* Play Button Overlay when paused */}
            {!isPlaying && (
              <button
                onClick={togglePlay}
                className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-[var(--primary)] text-black flex items-center justify-center shadow-lg hover:scale-105 transition pointer-events-auto"
              >
                <Play className="w-6 h-6 ml-0.5 fill-black" />
              </button>
            )}

            {/* Player Controls Bar */}
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 via-black/80 to-transparent p-3.5 space-y-2">
              {/* Scrubber with comment pins */}
              <VideoTimeline
                key={currentVersion.id}
                videoRef={videoRef}
                versionId={currentVersion.id}
                duration={duration}
                comments={versionComments}
              />

              {/* Control Buttons */}
              <div className="flex items-center justify-between text-xs text-white">
                <div className="flex items-center gap-3">
                  <button
                    onClick={togglePlay}
                    className="p-1 hover:text-[var(--primary)] transition"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={() => jumpRelative(-5)}
                    className="p-1 hover:text-[var(--primary)] transition"
                    title="Jump back 5s"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => jumpRelative(5)}
                    className="p-1 hover:text-[var(--primary)] transition"
                    title="Jump forward 5s"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1.5 ml-1">
                    <button
                      onClick={toggleMute}
                      className="p-1 hover:text-[var(--primary)] transition"
                    >
                      {isMuted ? (
                        <VolumeX className="w-4 h-4 text-rose-400" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setVolume(val);
                        if (videoRef.current) {
                          videoRef.current.volume = val;
                          videoRef.current.muted = false;
                        }
                        setIsMuted(false);
                      }}
                      className="w-14 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-[var(--primary)] hidden sm:block"
                    />
                  </div>

                  <span className="font-mono text-zinc-300 text-[11px] ml-1">
                    {formatSecondsToTimecode(currentTime)} / {formatSecondsToTimecode(duration)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-zinc-800/80 px-1.5 py-0.5 rounded border border-zinc-700/60">
                    {[0.5, 1, 1.5, 2].map((s) => (
                      <button
                        key={s}
                        onClick={() => handleSpeedChange(s)}
                        className={`text-[10px] px-1 rounded ${
                          playbackRate === s
                            ? "text-[var(--primary)] font-bold"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={toggleFullscreen}
                    className="p-1 hover:text-[var(--primary)] transition"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Capture Timestamp Bar */}
          <div className="flex items-center justify-between p-3 bg-[var(--card)] border border-zinc-800 rounded-xl text-xs">
            <div className="flex items-center gap-2">
              <span className="text-zinc-400">Playhead:</span>
              <span className="font-mono font-bold text-[var(--primary)] bg-yellow-400/10 px-2 py-0.5 rounded border border-yellow-400/25">
                {formatSecondsToTimecode(currentTime)}
              </span>
            </div>
            <button
              onClick={handleCaptureTimestamp}
              className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-bold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition text-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Add Comment at {formatSecondsToTimecode(currentTime)}</span>
            </button>
          </div>
        </div>

        {/* Right Column: Timestamp Comments & Actionable Checklist */}
            <div className="bg-[var(--card)] border border-zinc-800 rounded-xl p-4 flex flex-col min-h-[420px] h-[min(70vh,620px)]">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5 mb-2.5">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <span>Timestamped Revisions</span>
                <span className="text-[10px] bg-yellow-400/10 text-[var(--primary)] px-1.5 py-0.2 rounded-full font-mono font-bold">
                  {versionComments.length}
                </span>
              </h3>
              <p className="text-[10px] text-slate-500">
                Click timecode to scrub video directly
              </p>
            </div>

            {/* Filter buttons */}
            <div className="flex items-center gap-1 text-[10px] bg-[var(--surface-raised)] p-0.5 rounded-lg border border-slate-800">
              <button
                onClick={() => setActiveFilter("all")}
                className={`px-2 py-0.5 rounded ${
                  activeFilter === "all" ? "bg-slate-800 text-white font-semibold" : "text-slate-400 hover:text-white"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setActiveFilter("unresolved")}
                className={`px-2 py-0.5 rounded ${
                  activeFilter === "unresolved" ? "bg-slate-800 text-amber-400 font-semibold" : "text-slate-400 hover:text-white"
                }`}
              >
                Open
              </button>
              <button
                onClick={() => setActiveFilter("resolved")}
                className={`px-2 py-0.5 rounded ${
                  activeFilter === "resolved" ? "bg-slate-800 text-emerald-400 font-semibold" : "text-slate-400 hover:text-white"
                }`}
              >
                Done
              </button>
            </div>
          </div>

          {/* Comments scrollable list */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 text-xs">
            {filteredComments.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-zinc-500">
                <Clock className="w-6 h-6 mb-2 opacity-40 text-[var(--primary)]" />
                <p className="font-medium text-zinc-400 text-xs">No comments for this draft</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  Pause the video at any frame to leave a timestamped note.
                </p>
              </div>
            ) : (
              filteredComments.map((c) => (
                <div
                  key={c.id}
                  className={`p-2.5 rounded-lg border transition ${
                    c.is_resolved
                      ? "bg-[var(--surface)]/60 border-zinc-800/60 opacity-60"
                      : "bg-[var(--surface)] border-zinc-800 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={() => seekTo(c.timestamp_seconds)}
                        className="font-mono text-[11px] font-bold text-[var(--primary)] hover:text-yellow-300 bg-yellow-400/10 px-1.5 py-0.2 rounded border border-yellow-400/25 transition flex items-center gap-0.5"
                      >
                        <Play className="w-2 h-2 fill-current" />
                        <span>{c.timestamp_formatted}</span>
                      </button>
                      <span className="font-semibold text-zinc-200 text-[11px]">
                        {c.author_name}
                      </span>
                      <span
                        className={`text-[9px] px-1 py-0.1 rounded uppercase font-semibold ${
                          c.is_resolved
                            ? "bg-emerald-500/10 text-emerald-400"
                            : "bg-amber-500/10 text-amber-400"
                        }`}
                      >
                        {c.is_resolved ? "Resolved" : "Open"}
                      </span>
                    </div>

                    {/* Toggle resolve button */}
                    {currentUserRole !== "client" && <button
                      disabled={pendingCommentIds.has(c.id)}
                      aria-busy={pendingCommentIds.has(c.id)}
                      onClick={() => { void onToggleResolveComment(c.id); }}
                      className={`p-1 rounded transition ${
                        c.is_resolved
                          ? "text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20"
                          : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
                      }`}
                      title={c.is_resolved ? "Mark Open" : "Mark Resolved"}
                    >
                      {pendingCommentIds.has(c.id) ? <Clock className="h-3.5 w-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    </button>}
                  </div>

                  <p
                    className={`text-xs leading-relaxed ${
                      c.is_resolved ? "line-through text-zinc-500" : "text-zinc-300"
                    }`}
                  >
                    {c.comment}
                  </p>

                  {c.is_resolved && c.resolved_by && (
                    <p className="text-[10px] text-emerald-400/90 mt-1 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Addressed by {c.resolved_by}</span>
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Comment submission form */}
          <form
            onSubmit={handleSubmitComment}
            className="pt-2.5 border-t border-zinc-800 space-y-1.5 mt-auto"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">
                Timestamp:{" "}
                <strong className="text-[var(--primary)] font-mono">
                  {formatSecondsToTimecode(
                    commentTimestamp !== null ? commentTimestamp : currentTime
                  )}
                </strong>
              </span>
              {commentTimestamp !== null && (
                <button
                  type="button"
                  onClick={() => setCommentTimestamp(null)}
                  className="text-[10px] text-zinc-500 hover:text-zinc-300 underline"
                >
                  Use Live Head
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Share a clear, actionable note..."
                rows={2}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if (commentText.trim() && !isSubmittingComment) event.currentTarget.form?.requestSubmit();
                  }
                }}
                className="flex-1 resize-none bg-[var(--surface)] border border-zinc-700/80 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]/30"
              />
              <button
                type="submit"
                disabled={!commentText.trim() || isSubmittingComment}
                aria-label="Send comment"
                className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-black font-bold p-3 rounded-xl transition self-end"
              >
                {isSubmittingComment ? <Clock className="w-4 h-4 animate-pulse" /> : <Send className="w-3.5 h-3.5 text-black" />}
              </button>
            </div>
            {commentError && <p role="alert" className="text-xs text-rose-300">{commentError}</p>}
          </form>
        </div>
      </div>
    </div>
  );
}
