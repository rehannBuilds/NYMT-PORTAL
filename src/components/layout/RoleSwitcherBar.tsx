"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { User, Scissors, Shield, PlusCircle, Check, Loader2 } from "lucide-react";

export function RoleSwitcherBar() {
  const { user, role, login } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [switching, setSwitching] = useState<string | null>(null);

  const isCurrentPortal = (prefix: string) => {
    if (prefix === "/dashboard" && (pathname === "/dashboard" || pathname.startsWith("/projects/"))) return true;
    if (prefix === "/editor" && pathname.startsWith("/editor")) return true;
    if (prefix === "/admin" && pathname.startsWith("/admin")) return true;
    return false;
  };

  const handleQuickSwitch = async (targetRole: "client" | "editor" | "admin") => {
    setSwitching(targetRole);
    try {
      if (targetRole === "client") {
        if (role !== "client") {
          // Switch to client
          await login("studyrehan1@gmail.com", "Password_123!").catch(() => {});
        }
        router.push("/dashboard");
      } else if (targetRole === "editor") {
        if (role !== "editor") {
          await login("editor@nymtvideos.com", "Editor_NYMT_2026!").catch(() => {});
        }
        router.push("/editor");
      } else if (targetRole === "admin") {
        if (role !== "admin") {
          await login("admin@nymtvideos.com", "Admin_NYMT_2026!").catch(() => {});
        }
        router.push("/admin");
      }
    } finally {
      setTimeout(() => setSwitching(null), 500);
    }
  };

  return (
    <div className="bg-[#050505] border-b border-[#1f2229] py-2 px-4 text-xs">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left Status indicator */}
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-[#FFCC00] animate-pulse" />
          <span className="text-white font-bold tracking-tight uppercase font-mono text-[11px]">
            Portal Switcher:
          </span>
          <span className="text-neutral-400 font-mono text-[11px]">
            {user ? `${user.full_name} (${user.role.toUpperCase()})` : "Guest / Not signed in"}
          </span>
        </div>

        {/* Quick Portal Switcher Pills */}
        <div className="flex items-center gap-1.5 bg-[#0e0f13] p-1 border border-[#1f2229]">
          <button
            onClick={() => handleQuickSwitch("client")}
            disabled={!!switching}
            className={`px-3 py-1 font-mono uppercase text-[11px] font-bold tracking-wider transition flex items-center gap-1.5 cursor-pointer ${
              role === "client" || isCurrentPortal("/dashboard")
                ? "bg-[#FFCC00] text-black shadow-sm"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            {switching === "client" ? (
              <Loader2 className="w-3 h-3 animate-spin text-black" />
            ) : (
              <User className="w-3 h-3" />
            )}
            <span>Client Portal</span>
          </button>

          <button
            onClick={() => handleQuickSwitch("editor")}
            disabled={!!switching}
            className={`px-3 py-1 font-mono uppercase text-[11px] font-bold tracking-wider transition flex items-center gap-1.5 cursor-pointer ${
              role === "editor" || isCurrentPortal("/editor")
                ? "bg-[#FFCC00] text-black shadow-sm"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            {switching === "editor" ? (
              <Loader2 className="w-3 h-3 animate-spin text-black" />
            ) : (
              <Scissors className="w-3 h-3" />
            )}
            <span>Editor Suite</span>
          </button>

          <button
            onClick={() => handleQuickSwitch("admin")}
            disabled={!!switching}
            className={`px-3 py-1 font-mono uppercase text-[11px] font-bold tracking-wider transition flex items-center gap-1.5 cursor-pointer ${
              role === "admin" || isCurrentPortal("/admin")
                ? "bg-[#FFCC00] text-black shadow-sm"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            {switching === "admin" ? (
              <Loader2 className="w-3 h-3 animate-spin text-black" />
            ) : (
              <Shield className="w-3 h-3" />
            )}
            <span>Admin HQ</span>
          </button>

          <Link
            href="/projects/new"
            className="px-3 py-1 font-mono uppercase text-[11px] font-bold tracking-wider text-neutral-300 hover:text-[#FFCC00] transition flex items-center gap-1 border-l border-[#1f2229] ml-1 pl-2"
          >
            <PlusCircle className="w-3 h-3 text-[#FFCC00]" />
            <span>New Brief</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
