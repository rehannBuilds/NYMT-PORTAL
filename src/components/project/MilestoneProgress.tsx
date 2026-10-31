import React from "react";
import { ProjectStatus, PROJECT_STATUS_CONFIG } from "@/lib/types";
import { Check, Clock, Eye, Send, Sparkles } from "lucide-react";

interface MilestoneProgressProps {
  status: ProjectStatus;
}

const MILESTONES = [
  {
    id: "submitted",
    label: "Submitted",
    sublabel: "Request Received",
    stepIndex: 1,
    icon: Send,
  },
  {
    id: "in_production",
    label: "Production",
    sublabel: "Editing & Cuts",
    stepIndex: 3,
    icon: Clock,
  },
  {
    id: "ready_for_review",
    label: "Client Review",
    sublabel: "Draft Approval",
    stepIndex: 4,
    icon: Eye,
  },
  {
    id: "delivered",
    label: "Final Delivery",
    sublabel: "4K Master Ready",
    stepIndex: 6,
    icon: Sparkles,
  },
];

export function MilestoneProgress({ status }: MilestoneProgressProps) {
  const currentStep = PROJECT_STATUS_CONFIG[status]?.stepIndex || 1;

  return (
    <div className="w-full bg-[var(--card)] border border-[var(--border)] p-5 sm:p-6">
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-xs font-mono uppercase tracking-[0.18em] text-neutral-400">
          Production Pipeline Stage
        </h3>
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--primary)]">
          Stage: {PROJECT_STATUS_CONFIG[status]?.label}
        </span>
      </div>

      <div className="relative">
        {/* Background track line */}
        <div className="absolute top-4 left-6 right-6 h-0.5 bg-[var(--border)] -translate-y-1/2 z-0" />

        {/* Active progress fill */}
        <div
          className="absolute top-4 left-6 h-0.5 bg-[var(--primary)] -translate-y-1/2 z-0 transition-all duration-300"
          style={{
            width: `${Math.min(
              100,
              Math.max(0, ((currentStep - 1) / (6 - 1)) * 100)
            )}%`,
          }}
        />

        {/* Milestone Steps */}
        <div className="relative z-10 flex items-start justify-between">
          {MILESTONES.map((m, idx) => {
            const isCompleted = currentStep > m.stepIndex;
            const isCurrent =
              currentStep === m.stepIndex ||
              (idx < MILESTONES.length - 1 &&
                currentStep >= m.stepIndex &&
                currentStep < MILESTONES[idx + 1].stepIndex);
            const Icon = m.icon;

            return (
              <div key={m.id} className="flex flex-col items-center text-center">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                    isCompleted
                      ? "bg-white text-black font-bold"
                      : isCurrent
                      ? "bg-[var(--primary)] text-black font-bold ring-4 ring-[var(--primary)]/20"
                      : "bg-[var(--background)] text-neutral-500 border border-[var(--border)]"
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </div>

                <div className="mt-2.5">
                  <p
                    className={`text-xs font-bold uppercase tracking-wider ${
                      isCurrent
                        ? "text-[var(--primary)]"
                        : isCompleted
                        ? "text-white"
                        : "text-neutral-500"
                    }`}
                  >
                    {m.label}
                  </p>
                  <p className="text-[11px] text-neutral-500 hidden sm:block mt-0.5">
                    {m.sublabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
