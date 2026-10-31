import React from "react";
import { ProjectStatus, PROJECT_STATUS_CONFIG } from "@/lib/types";

interface StatusBadgeProps {
  status: ProjectStatus;
  size?: "sm" | "md" | "lg";
  showDot?: boolean;
}

export function StatusBadge({
  status,
  size = "md",
  showDot = true,
}: StatusBadgeProps) {
  const config = PROJECT_STATUS_CONFIG[status] || {
    label: status,
    color: "text-slate-300",
    bgColor: "bg-slate-700/20",
    borderColor: "border-slate-700",
  };

  const sizeClasses = {
    sm: "text-[10px] px-2 py-0.5 gap-1.5",
    md: "text-xs px-2.5 py-1 gap-1.5",
    lg: "text-sm px-3.5 py-1.5 gap-2 font-medium",
  };

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full border ${config.bgColor} ${config.color} ${config.borderColor} ${sizeClasses[size]} transition-colors`}
    >
      {showDot && (
        <span
          className={`rounded-full ${
            size === "sm" ? "w-1.5 h-1.5" : "w-2 h-2"
          } ${
            status === "ready_for_review"
              ? "bg-emerald-400 animate-pulse"
              : status === "in_production"
              ? "bg-[var(--primary)] animate-pulse"
              : status === "internal_review"
              ? "bg-amber-400 animate-pulse"
              : status === "delivered"
              ? "bg-emerald-300"
              : "bg-current opacity-80"
          }`}
        />
      )}
      <span>{config.label}</span>
    </span>
  );
}
