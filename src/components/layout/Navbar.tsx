"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  Film,
  PlusCircle,
  LayoutDashboard,
  Shield,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Scissors,
  Users,
} from "lucide-react";

export function Navbar() {
  const { user, role, logout } = useAuth();
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);

  const isLinkActive = (path: string) => {
    if (path === "/dashboard" && pathname === "/dashboard") return true;
    if (path === "/editor" && pathname.startsWith("/editor")) return true;
    if (path === "/admin" && pathname.startsWith("/admin")) return true;
    if (path === "/projects/new" && pathname === "/projects/new") return true;
    return false;
  };

  return (
    <nav className="sticky top-0 z-50 bg-[#050505]/95 backdrop-blur-md border-b border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700 flex items-center justify-center text-[#FFCC00] group-hover:border-[#FFCC00] transition">
                <Film className="w-4 h-4" />
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-base tracking-tight text-white">
                  NYMT <span className="text-[#FFCC00]">VIDEOS</span>
                </span>
                <span className="text-[9px] tracking-widest text-zinc-500 uppercase font-semibold">
                  Creative Post-Production
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            {!user && (
              <div className="hidden md:flex items-center gap-2 text-xs font-mono uppercase tracking-wider">
                <Link
                  href="/dashboard"
                  className="px-3 py-1.5 text-neutral-400 hover:text-white transition flex items-center gap-1.5"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-[#FFCC00]" />
                  <span>Client Workspace</span>
                </Link>
                <Link
                  href="/editor"
                  className="px-3 py-1.5 text-neutral-400 hover:text-white transition flex items-center gap-1.5"
                >
                  <Scissors className="w-3.5 h-3.5 text-[#FFCC00]" />
                  <span>Editor Suite</span>
                </Link>
                <Link
                  href="/admin"
                  className="px-3 py-1.5 text-neutral-400 hover:text-white transition flex items-center gap-1.5"
                >
                  <Shield className="w-3.5 h-3.5 text-[#FFCC00]" />
                  <span>Admin Control</span>
                </Link>
              </div>
            )}

            {user && (
              <div className="hidden md:flex items-center gap-1.5 text-sm font-medium">
                {role === "client" && (
                  <>
                    <Link
                      href="/dashboard"
                      className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition ${
                        isLinkActive("/dashboard")
                          ? "bg-zinc-900 text-white font-semibold border border-zinc-800"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <LayoutDashboard className="w-4 h-4 text-[#FFCC00]" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      href="/projects/new"
                      className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition ${
                        isLinkActive("/projects/new")
                          ? "bg-zinc-900 text-white font-semibold border border-zinc-800"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <PlusCircle className="w-4 h-4 text-[#FFCC00]" />
                      <span>New Project</span>
                    </Link>
                  </>
                )}

                {role === "editor" && (
                  <Link
                    href="/editor"
                    className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition ${
                      isLinkActive("/editor")
                        ? "bg-zinc-900 text-white font-semibold border border-zinc-800"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Scissors className="w-4 h-4 text-[#FFCC00]" />
                    <span>Assigned Projects</span>
                  </Link>
                )}

                {role === "admin" && (
                  <>
                    <Link
                      href="/admin"
                      className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition ${
                        isLinkActive("/admin")
                          ? "bg-zinc-900 text-white font-semibold border border-zinc-800"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <Shield className="w-4 h-4 text-[#FFCC00]" />
                      <span>Admin Control</span>
                    </Link>
                    <Link
                      href="/editor"
                      className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition ${
                        isLinkActive("/editor")
                          ? "bg-zinc-900 text-white font-semibold border border-zinc-800"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <Scissors className="w-4 h-4 text-zinc-400" />
                      <span>Editor View</span>
                    </Link>
                    <Link
                      href="/dashboard"
                      className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition ${
                        isLinkActive("/dashboard")
                          ? "bg-zinc-900 text-white font-semibold border border-zinc-800"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      <LayoutDashboard className="w-4 h-4 text-zinc-400" />
                      <span>Client View</span>
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Header Section */}
          <div className="flex items-center gap-3">
            {user ? (
              <>
                {role === "client" && (
                  <Link
                    href="/projects/new"
                    className="hidden sm:inline-flex items-center gap-2 bg-[#FFCC00] hover:bg-[#E6B800] text-black font-bold text-xs tracking-wider uppercase px-4 py-2 rounded-xl transition shadow-lg shadow-yellow-500/10"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Submit Project</span>
                  </Link>
                )}

                {/* Profile menu */}
                <div className="relative">
                  <button
                    onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
                    className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-zinc-900 border border-zinc-800 text-left transition"
                  >
                    <div className="w-8 h-8 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-bold text-white uppercase">
                      {user.full_name?.slice(0, 2) || "NY"}
                    </div>
                    <div className="hidden lg:flex flex-col">
                      <span className="text-xs font-bold text-white line-clamp-1">
                        {user.full_name}
                      </span>
                      <span className="text-[10px] text-[#FFCC00] uppercase font-mono font-semibold">
                        {user.role}
                      </span>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400 hidden lg:block" />
                  </button>

                  {/* Dropdown Menu */}
                  {isProfileDropdownOpen && (
                    <div
                      className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#0e0f13] shadow-2xl py-2 z-50 border border-zinc-800"
                      onClick={() => setIsProfileDropdownOpen(false)}
                    >
                      <div className="px-4 py-3 border-b border-zinc-800">
                        <p className="text-sm font-bold text-white">{user.full_name}</p>
                        <p className="text-xs text-zinc-400 truncate">{user.email}</p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-yellow-400/10 text-[#FFCC00] border border-yellow-400/20 font-mono">
                            {user.role}
                          </span>
                          {user.email_verified ? (
                            <span className="text-[10px] text-emerald-400">Verified</span>
                          ) : (
                            <span className="text-[10px] text-amber-400">Unverified</span>
                          )}
                        </div>
                      </div>

                      <div className="py-1 text-xs">
                        <Link
                          href="/settings"
                          className="flex items-center gap-2 px-4 py-2 text-zinc-300 hover:bg-zinc-900 hover:text-white"
                        >
                          <Settings className="w-4 h-4 text-zinc-400" />
                          <span>Account Settings</span>
                        </Link>
                        {role === "admin" && (
                          <Link
                            href="/admin"
                            className="flex items-center gap-2 px-4 py-2 text-zinc-300 hover:bg-zinc-900 hover:text-white"
                          >
                            <Shield className="w-4 h-4 text-[#FFCC00]" />
                            <span>Admin Dashboard</span>
                          </Link>
                        )}
                        {role === "editor" && (
                          <Link
                            href="/editor"
                            className="flex items-center gap-2 px-4 py-2 text-zinc-300 hover:bg-zinc-900 hover:text-white"
                          >
                            <Scissors className="w-4 h-4 text-[#FFCC00]" />
                            <span>Editor Workspace</span>
                          </Link>
                        )}
                      </div>

                      <div className="border-t border-zinc-800 pt-1 mt-1">
                        <button
                          onClick={logout}
                          className="w-full flex items-center gap-2 px-4 py-2 text-xs text-rose-400 hover:bg-rose-500/10 transition"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <Link
                  href="/login"
                  className="text-xs font-semibold text-zinc-300 hover:text-white px-3 py-2 transition"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="py-2 px-4 rounded-xl bg-[#FFCC00] hover:bg-[#E6B800] text-black font-bold text-xs tracking-wider uppercase transition shadow-lg shadow-yellow-500/10"
                >
                  Register
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <div className="md:hidden flex items-center">
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2 rounded-xl text-zinc-400 hover:text-white border border-zinc-800"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-zinc-800 bg-[#08090b] px-4 py-4 space-y-3 text-sm">
          {user ? (
            <>
              {role === "client" && (
                <>
                  <Link
                    href="/dashboard"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block py-2 text-zinc-300 hover:text-white font-medium"
                  >
                    Client Dashboard
                  </Link>
                  <Link
                    href="/projects/new"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="block py-2 text-[#FFCC00] font-bold"
                  >
                    Submit New Project
                  </Link>
                </>
              )}
              {role === "editor" && (
                <Link
                  href="/editor"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block py-2 text-[#FFCC00] font-bold"
                >
                  Assigned Projects
                </Link>
              )}
              {role === "admin" && (
                <Link
                  href="/admin"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="block py-2 text-[#FFCC00] font-bold"
                >
                  Admin Operations
                </Link>
              )}
              <Link
                href="/settings"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block py-2 text-zinc-400 hover:text-white"
              >
                Account Settings
              </Link>
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  logout();
                }}
                className="block py-2 text-rose-400 text-left w-full font-semibold"
              >
                Sign Out
              </button>
            </>
          ) : (
            <div className="flex gap-3 pt-2">
              <Link
                href="/login"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex-1 text-center py-2.5 bg-zinc-900 border border-zinc-800 text-white rounded-xl text-xs font-semibold"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex-1 text-center py-2.5 bg-[#FFCC00] text-black font-bold text-xs uppercase rounded-xl"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
