"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import {
  User,
  Palette,
  Bell,
  Database,
  CheckCircle2,
} from "lucide-react";

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [company, setCompany] = useState(user?.company_name || "");
  const [email] = useState(user?.email || "");

  // Brand Kit Presets
  const [primaryBrandColor, setPrimaryBrandColor] = useState("#447793");
  const [brandFont, setBrandFont] = useState("Inter / Modern Sans");
  const [defaultRatio, setDefaultRatio] = useState("16:9");

  // Notifications
  const [notifyDraft, setNotifyDraft] = useState(true);
  const [notifyRevision, setNotifyRevision] = useState(true);
  const [notifyDelivery, setNotifyDelivery] = useState(true);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    try {
      setIsSaving(true);
      await api.patchProfile({
        full_name: fullName,
        company_name: company,
      });

      await refreshUser();

      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-10">
      <div className="border-b border-[var(--border)] pb-6">
        <span className="text-xs font-mono uppercase tracking-[0.2em] text-[var(--primary)] block mb-2">
          Profile & Preferences
        </span>
        <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
          Account Settings
        </h1>
        <p className="text-neutral-400 text-sm mt-1 max-w-xl font-light">
          Manage your agency credentials, brand styling presets, and portal notifications.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-8">
        {/* Profile Card */}
        <div className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-4">
            <User className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Profile Details
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Company / Brand Name</label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Email Address</label>
              <input
                type="email"
                disabled
                value={email}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3.5 py-2.5 text-neutral-400 text-xs cursor-not-allowed opacity-75 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Account Role</label>
              <div className="pt-1">
                <span className="capitalize px-3 py-1 bg-black text-[var(--primary)] font-mono font-bold text-xs border border-[var(--border)]">
                  {user?.role}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Brand Presets */}
        <div className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-4">
            <Palette className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Brand Styling Presets
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Primary Brand Hex</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={primaryBrandColor}
                  onChange={(e) => setPrimaryBrandColor(e.target.value)}
                  className="w-9 h-9 bg-transparent border-0 cursor-pointer"
                />
                <input
                  type="text"
                  value={primaryBrandColor}
                  onChange={(e) => setPrimaryBrandColor(e.target.value)}
                  className="w-full bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-white font-mono uppercase focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Preferred Typography</label>
              <input
                type="text"
                value={brandFont}
                onChange={(e) => setBrandFont(e.target.value)}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-neutral-300 font-semibold">Default Aspect Ratio</label>
              <select
                value={defaultRatio}
                onChange={(e) => setDefaultRatio(e.target.value)}
                className="w-full bg-[var(--background)] border border-[var(--border)] px-3.5 py-2.5 text-white text-xs focus:outline-none focus:border-[var(--primary)] font-mono"
              >
                <option value="16:9">16:9 Landscape (YouTube/TV)</option>
                <option value="9:16">9:16 Vertical (TikTok/Reels)</option>
                <option value="1:1">1:1 Square</option>
                <option value="4:5">4:5 Social Ads</option>
              </select>
            </div>
          </div>
        </div>

        {/* Notifications & System Diagnostics */}
        <div className="bg-[var(--card)] border border-[var(--border)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-4">
            <Bell className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Email Notifications
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-3 cursor-pointer p-3 bg-[var(--background)] border border-[var(--border)] hover:border-[var(--border)] transition">
              <input
                type="checkbox"
                checked={notifyDraft}
                onChange={(e) => setNotifyDraft(e.target.checked)}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              <div>
                <p className="font-semibold text-white">Draft Ready for Review</p>
                <p className="text-neutral-400 text-xs">
                  Receive an instant email when video editors upload a new cut for your review.
                </p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer p-3 bg-[var(--background)] border border-[var(--border)] hover:border-[var(--border)] transition">
              <input
                type="checkbox"
                checked={notifyRevision}
                onChange={(e) => setNotifyRevision(e.target.checked)}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              <div>
                <p className="font-semibold text-white">Revision Feedback Updates</p>
                <p className="text-neutral-400 text-xs">
                  Get notified when an editor resolves your timestamped notes.
                </p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer p-3 bg-[var(--background)] border border-[var(--border)] hover:border-[var(--border)] transition">
              <input
                type="checkbox"
                checked={notifyDelivery}
                onChange={(e) => setNotifyDelivery(e.target.checked)}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              <div>
                <p className="font-semibold text-white">Master Deliverable Alert</p>
                <p className="text-neutral-400 text-xs">
                  Get alerted the moment final master packages are ready to download.
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Save button */}
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[var(--primary)] font-semibold">
            {savedSuccess ? "✓ Profile and preferences updated!" : ""}
          </span>
          <button
            type="submit"
            disabled={isSaving}
            className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-black text-xs font-bold uppercase tracking-wider px-8 py-3 transition cursor-pointer"
          >
            {isSaving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
