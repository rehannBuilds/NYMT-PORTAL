import React from "react";
import Link from "next/link";
import { Project, UserRole } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";
import { formatCurrency } from "@/lib/utils";
import {
  ArrowRight,
  Eye,
  CheckCircle2,
  Film,
} from "lucide-react";

interface ProjectCardProps {
  project: Project;
  userRole: UserRole | null;
}

export function ProjectCard({ project, userRole }: ProjectCardProps) {
  const isClient = userRole === "client";
  const isEditor = userRole === "editor";
  const linkHref = isClient
    ? `/projects/${project.id}`
    : isEditor
    ? `/editor/projects/${project.id}`
    : `/admin/projects/${project.id}`;

  const latestThumbnail =
    (project.versions && project.versions[project.versions.length - 1]?.thumbnail_url) ||
    "https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=600&auto=format&fit=crop&q=80";

  const profit = (project.price || 0) - (project.editor_cost || 0);

  return (
    <div className="bg-[var(--card)] border border-zinc-800 hover:border-zinc-700 rounded-2xl overflow-hidden shadow-2xl transition duration-200 flex flex-col group">
      {/* Thumbnail Header */}
      <div className="relative h-44 bg-zinc-950 overflow-hidden">
        <img
          src={latestThumbnail}
          alt={project.title}
          className="w-full h-full object-cover group-hover:scale-105 transition duration-500 opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--card)] via-black/30 to-black/60" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
          <StatusBadge status={project.status} size="sm" />
          <span className="bg-black/80  text-[10px] text-zinc-300 font-mono px-2.5 py-1 rounded-md border border-white/10 uppercase">
            {project.aspect_ratio} • {project.video_type.replace(/_/g, " ")}
          </span>
        </div>

        {/* Status Alerts */}
        {project.status === "ready_for_review" && (
          <div className="absolute bottom-3 left-3 right-3 bg-[var(--primary)] text-black text-xs font-bold px-3 py-1.5 rounded-xl flex items-center justify-between shadow-lg">
            <span className="flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-black" />
              <span>Draft Ready for Review</span>
            </span>
            <span className="text-[10px] bg-black/20 text-black px-1.5 py-0.5 rounded uppercase font-extrabold">
              Action
            </span>
          </div>
        )}

        {project.status === "delivered" && (
          <div className="absolute bottom-3 left-3 right-3 bg-emerald-500 text-black text-xs font-bold px-3 py-1.5 rounded-xl flex items-center justify-between shadow-lg">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-black" />
              <span>Master Deliverable Ready</span>
            </span>
            <span className="text-[10px] bg-black/20 text-black px-1.5 py-0.5 rounded uppercase font-extrabold">
              4K ProRes
            </span>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div>
          <h3 className="font-extrabold text-white text-base line-clamp-1 group-hover:text-[var(--primary)] transition duration-150">
            {project.title}
          </h3>
          <p className="text-zinc-400 text-xs line-clamp-2 mt-1.5 leading-relaxed">
            {project.description || "Video post-production project"}
          </p>
        </div>

        {/* Metadata */}
        <div className="flex items-center justify-between text-xs text-zinc-400 border-t border-zinc-800/80 pt-3">
          <span className="truncate">
            {project.target_duration || "Standard"} • {project.assets?.length || 0} Asset(s)
          </span>
          <span className="text-zinc-500 font-mono text-[11px]">
            {project.versions?.length || 0} Cut(s)
          </span>
        </div>

        {/* Admin Financials (Admin Only) */}
        {userRole === "admin" && (
          <div className="bg-[var(--input)] p-2.5 rounded-xl border border-zinc-800 text-xs flex items-center justify-between">
            <span className="text-zinc-400">
              Price: <strong className="text-white">{project.price ? formatCurrency(project.price) : "Quote Pending"}</strong>
            </span>
            {project.editor_cost !== undefined && (
              <span className="text-emerald-400 font-semibold">
                Margin: {formatCurrency(profit)}
              </span>
            )}
          </div>
        )}

        {/* Action Link */}
        <div className="pt-1 flex items-center justify-between">
          <span className="text-[11px] text-zinc-500">
            {project.comments?.length || 0} revision note(s)
          </span>

          <Link
            href={linkHref}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-[var(--primary)] text-zinc-300 hover:text-black text-xs font-bold transition border border-zinc-800 hover:border-[var(--primary)]"
          >
            <span>{project.status === "ready_for_review" ? "Review Draft" : "Workspace"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
