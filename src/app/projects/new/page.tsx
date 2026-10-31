"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import {
  AspectRatio,
  ProjectAsset,
  VideoType,
} from "@/lib/types";
import {
  Film,
  Upload,
  Link as LinkIcon,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  FileAudio,
  FileVideo,
  Image as ImageIcon,
  Music,
  Type,
  X,
  Sparkles,
  Loader2,
} from "lucide-react";
import confetti from "canvas-confetti";

interface UploadedItem {
  id: string;
  name: string;
  size: number;
  type: ProjectAsset["file_type"];
  progress: number;
  url: string;
  file?: File;
}

export default function NewProjectPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Step 1: Basics
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoType, setVideoType] = useState<VideoType>("commercial_ad");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [targetDuration, setTargetDuration] = useState("60 seconds");

  // Step 2: Assets
  const [assets, setAssets] = useState<UploadedItem[]>([]);
  const [footageDriveLink, setFootageDriveLink] = useState("");

  // Step 3: ONLY the 3 required optional fields + Extra Preferences
  const [refUrlInput, setRefUrlInput] = useState("");
  const [referenceLinks, setReferenceLinks] = useState<string[]>([]);
  const [preferredFontStyle, setPreferredFontStyle] = useState("");
  const [musicPreference, setMusicPreference] = useState("");
  const [extraPreferences, setExtraPreferences] = useState("");

  const handleAddReference = () => {
    if (refUrlInput.trim() && !referenceLinks.includes(refUrlInput.trim())) {
      setReferenceLinks([...referenceLinks, refUrlInput.trim()]);
      setRefUrlInput("");
    }
  };

  const handleRemoveReference = (url: string) => {
    setReferenceLinks(referenceLinks.filter((l) => l !== url));
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: ProjectAsset["file_type"]
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > 200 * 1024 * 1024) {
        setSubmitError(`${file.name} exceeds the 200 MB project asset limit.`);
        continue;
      }
      const newAsset: UploadedItem = {
        id: `up_${Date.now()}_${i}`,
        name: file.name,
        size: file.size,
        type: type,
        progress: 100,
        url: "",
        file,
      };
      setAssets((prev) => [...prev, newAsset]);
    }
  };

  const handleRemoveAsset = (id: string) => {
    setAssets(assets.filter((a) => a.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      alert("Please enter a project title");
      setCurrentStep(1);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    let savedProjectId: string | null = null;

    try {
      const externalAssets: ProjectAsset[] = assets.filter((a) => !a.file).map((a) => ({
        id: a.id,
        project_id: "",
        file_name: a.name,
        file_type: a.type,
        file_url: a.url,
        file_size: a.size,
        uploaded_at: new Date().toISOString(),
      }));

      if (footageDriveLink.trim()) {
        externalAssets.push({
          id: `asset_drive_${Date.now()}`,
          project_id: "",
          file_name: "Raw Footage Cloud Drive",
          file_type: "footage",
          file_url: footageDriveLink.trim(),
          is_external_link: true,
          uploaded_at: new Date().toISOString(),
        });
      }

      // Persist directly to backend database
      const res = await api.createProject({
        title: title.trim(),
        description,
        video_type: videoType,
        aspect_ratio: aspectRatio,
        target_duration: targetDuration,
        reference_links: referenceLinks,
        preferred_font_style: preferredFontStyle,
        music_preference: musicPreference,
        extra_preferences: extraPreferences,
        additional_notes: extraPreferences,
        assets: externalAssets,
      });

      const created = res.project;
      savedProjectId = created.id;

      for (const asset of assets) {
        if (!asset.file) continue;
        const uploaded = await api.upload(created.id, asset.file, "asset");
        await api.addAsset(created.id, {
          file_name: uploaded.file_name,
          file_type: asset.type,
          file_url: uploaded.file_url,
          file_size: uploaded.file_size,
          storage_key: uploaded.storage_key,
          is_external_link: false,
        });
      }

      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.5 },
      });

      setTimeout(() => {
        router.push(`/projects/${created.id}`);
      }, 500);
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : "Failed to create project.";
      if (savedProjectId) {
        setSubmitError(`Your project was saved, but an asset could not be uploaded: ${msg}`);
        router.push(`/projects/${savedProjectId}`);
        return;
      }
      setSubmitError(msg);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 w-full">
      {/* Title & Progress Header */}
      <div className="mb-10">
        <span className="text-[11px] font-bold tracking-widest text-[var(--primary)] uppercase block">
          Creative Intake Portal
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight mt-1">
          Submit New Video Project
        </h1>
        <p className="text-zinc-400 text-sm mt-1.5">
          Provide your project brief, assets, and creative preferences. Our studio will review and assign an editor.
        </p>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 sm:gap-3 mt-8 overflow-x-auto pb-2">
          {[
            { num: 1, label: "Format & Brief" },
            { num: 2, label: "Raw Footage & Assets" },
            { num: 3, label: "Creative Preferences" },
            { num: 4, label: "Review & Submit" },
          ].map((s) => (
            <div key={s.num} className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCurrentStep(s.num)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition ${
                  currentStep === s.num
                    ? "bg-[var(--primary)] text-black shadow-lg shadow-yellow-500/10"
                    : currentStep > s.num
                    ? "bg-zinc-900 text-[var(--primary)] border border-zinc-800"
                    : "bg-zinc-950 text-zinc-500 border border-zinc-900"
                }`}
              >
                <span>{s.num}.</span>
                <span>{s.label}</span>
              </button>
              {s.num < 4 && <div className="w-3 sm:w-6 h-px bg-zinc-800" />}
            </div>
          ))}
        </div>
      </div>

      {submitError && (
        <div className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {submitError}
        </div>
      )}

      {/* Main Multi-Step Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[var(--card)] border border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-7 shadow-2xl"
      >
        {/* STEP 1: BASICS */}
        {currentStep === 1 && (
          <div className="space-y-6">
            <h2 className="text-base font-bold text-white uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2.5">
              <Film className="w-5 h-5 text-[var(--primary)]" />
              <span>Step 1: Project Format & Objectives</span>
            </h2>

            <div className="space-y-5 text-sm">
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Q4 Brand Reveal Video — Cinematic Cut"
                  className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
                  Project Description & Target Audience
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the objective, tone, key message, and audience for this cut..."
                  className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {/* Video Format Type */}
              <div>
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
                  Video Format Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: "commercial_ad", label: "Commercial / Ad" },
                    { id: "tiktok_reel_short", label: "TikTok / Reel / Short" },
                    { id: "youtube_long", label: "YouTube Longform" },
                    { id: "corporate_brand", label: "Corporate / Brand" },
                    { id: "vsl_sales", label: "VSL / Sales Video" },
                    { id: "documentary", label: "Documentary Cut" },
                    { id: "podcast_cut", label: "Podcast Clips" },
                    { id: "other", label: "Custom Production" },
                  ].map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setVideoType(type.id as VideoType)}
                      className={`p-3 rounded-xl border text-left transition ${
                        videoType === type.id
                          ? "bg-yellow-400/10 border-[var(--primary)] text-[var(--primary)] font-bold"
                          : "bg-[var(--input)] border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700"
                      }`}
                    >
                      <span className="text-xs">{type.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Aspect Ratio & Target Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
                    Aspect Ratio
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { id: "16:9", label: "16:9", sub: "Landscape" },
                      { id: "9:16", label: "9:16", sub: "Vertical" },
                      { id: "1:1", label: "1:1", sub: "Square" },
                      { id: "4:5", label: "4:5", sub: "Feed" },
                    ].map((ar) => (
                      <button
                        key={ar.id}
                        type="button"
                        onClick={() => setAspectRatio(ar.id as AspectRatio)}
                        className={`p-2.5 rounded-xl border text-center transition ${
                          aspectRatio === ar.id
                            ? "bg-[var(--primary)] text-black border-[var(--primary)] font-bold"
                            : "bg-[var(--input)] border-zinc-800 text-zinc-400 hover:text-white"
                        }`}
                      >
                        <p className="font-extrabold text-xs">{ar.label}</p>
                        <p className="text-[10px] opacity-80">{ar.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider mb-2">
                    Target Duration
                  </label>
                  <input
                    type="text"
                    value={targetDuration}
                    onChange={(e) => setTargetDuration(e.target.value)}
                    placeholder="e.g. 60 seconds, 3-5 minutes"
                    className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: ASSET UPLOADS */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <h2 className="text-base font-bold text-white uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2.5">
              <Upload className="w-5 h-5 text-[var(--primary)]" />
              <span>Step 2: Source Media & Assets</span>
            </h2>

            {/* Upload Dropzones */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <label className="border border-dashed border-zinc-700 hover:border-[var(--primary)] bg-[var(--input)] rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition group">
                <FileAudio className="w-7 h-7 text-[var(--primary)] mb-2 group-hover:scale-110 transition" />
                <span className="text-sm font-bold text-white">Voiceover / Audio</span>
                <span className="text-xs text-zinc-500 mt-0.5">MP3, WAV, AAC</span>
                <input
                  type="file"
                  multiple
                  accept="audio/*"
                  onChange={(e) => handleFileUpload(e, "voiceover")}
                  className="hidden"
                />
              </label>

              <label className="border border-dashed border-zinc-700 hover:border-[var(--primary)] bg-[var(--input)] rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition group">
                <FileVideo className="w-7 h-7 text-sky-400 mb-2 group-hover:scale-110 transition" />
                <span className="text-sm font-bold text-white">Clips / Raw Media</span>
                <span className="text-xs text-zinc-500 mt-0.5">MP4, MOV, ProRes</span>
                <input
                  type="file"
                  multiple
                  accept="video/*"
                  onChange={(e) => handleFileUpload(e, "footage")}
                  className="hidden"
                />
              </label>

              <label className="border border-dashed border-zinc-700 hover:border-[var(--primary)] bg-[var(--input)] rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition group">
                <ImageIcon className="w-7 h-7 text-emerald-400 mb-2 group-hover:scale-110 transition" />
                <span className="text-sm font-bold text-white">Brand Logos & Kit</span>
                <span className="text-xs text-zinc-500 mt-0.5">PNG, SVG, ZIP, PDF</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,.zip,.pdf"
                  onChange={(e) => handleFileUpload(e, "logo")}
                  className="hidden"
                />
              </label>
            </div>

            {/* Cloud Footage Drive Link */}
            <div className="bg-[var(--input)] border border-zinc-800 p-4 rounded-xl space-y-2 text-sm">
              <label className="block font-bold text-zinc-300 text-xs uppercase tracking-wider">
                Large Footage Cloud Folder Link (Optional)
              </label>
              <div className="flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-[var(--primary)] shrink-0 ml-1" />
                <input
                  type="url"
                  value={footageDriveLink}
                  onChange={(e) => setFootageDriveLink(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/... or Dropbox link"
                  className="w-full bg-[var(--surface)] border border-zinc-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
              <p className="text-xs text-zinc-500">
                Recommended for raw footage files exceeding 1GB. Please ensure sharing permissions allow viewing.
              </p>
            </div>

            {/* Attached Assets List */}
            {assets.length > 0 && (
              <div className="space-y-2 pt-1">
                <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                  Attached Files ({assets.length})
                </h4>
                <div className="space-y-2">
                  {assets.map((asset) => (
                    <div
                      key={asset.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--input)] border border-zinc-800 text-sm"
                    >
                      <div className="flex items-center gap-3 truncate">
                        <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                        <span className="text-white font-medium truncate">{asset.name}</span>
                        <span className="text-xs text-zinc-500 uppercase">
                          {(asset.size / 1024 / 1024).toFixed(1)} MB • {asset.type}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAsset(asset.id)}
                        className="p-1.5 text-zinc-500 hover:text-rose-400 transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: OPTIONAL PREFERENCES ONLY */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div className="border-b border-zinc-800 pb-3">
              <h2 className="text-base font-bold text-white uppercase tracking-wider">
                Step 3: Creative Specifications (Optional)
              </h2>
              <p className="text-zinc-400 text-xs mt-1">
                All fields below are strictly optional. You may proceed and submit without filling in any of them.
              </p>
            </div>

            <div className="space-y-5 text-sm">
              {/* Field 1: Reference Video Links */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider">
                  1. Reference Video Links (Optional)
                </label>
                <p className="text-xs text-zinc-400">
                  Share video URLs (YouTube, Vimeo, TikTok, Instagram) that match your preferred pacing or style.
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={refUrlInput}
                    onChange={(e) => setRefUrlInput(e.target.value)}
                    placeholder="https://youtube.com/watch?v=... or reference URL"
                    className="flex-1 bg-[var(--input)] border border-zinc-700/80 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddReference}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold uppercase tracking-wider px-4 py-2.5 rounded-xl border border-zinc-700"
                  >
                    Add Link
                  </button>
                </div>

                {referenceLinks.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {referenceLinks.map((url, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--input)] border border-zinc-800 text-xs text-[var(--primary)]"
                      >
                        <a href={url} target="_blank" rel="noreferrer" className="truncate hover:underline">
                          {url}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRemoveReference(url)}
                          className="text-zinc-500 hover:text-rose-400 ml-2"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Field 2: Preferred Font Style */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Type className="w-4 h-4 text-[var(--primary)]" />
                  <span>2. Preferred Font Style (Optional)</span>
                </label>
                <p className="text-xs text-zinc-400">
                  Specify typography or captions (e.g. Modern sans-serif, bold dynamic captions, minimal lower thirds).
                </p>
                <input
                  type="text"
                  value={preferredFontStyle}
                  onChange={(e) => setPreferredFontStyle(e.target.value)}
                  placeholder="e.g. Modern Sans-Serif (Geist / Inter), bold dynamic captions"
                  className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {/* Field 3: Music Preference */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-[var(--primary)]" />
                  <span>3. Music Preference (Optional)</span>
                </label>
                <p className="text-xs text-zinc-400">
                  Describe preferred music, mood, genre, or provide a link to a reference track.
                </p>
                <input
                  type="text"
                  value={musicPreference}
                  onChange={(e) => setMusicPreference(e.target.value)}
                  placeholder="e.g. Upbeat electronic synth, subtle lo-fi beat, or Spotify link"
                  className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {/* Extra Preferences */}
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-bold text-zinc-300 uppercase tracking-wider">
                  Extra Preferences & Instructions (Optional)
                </label>
                <textarea
                  rows={4}
                  value={extraPreferences}
                  onChange={(e) => setExtraPreferences(e.target.value)}
                  placeholder="Any additional instructions or specific priorities for the editing team..."
                  className="w-full bg-[var(--input)] border border-zinc-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: REVIEW & CONFIRM */}
        {currentStep === 4 && (
          <div className="space-y-6">
            <h2 className="text-base font-bold text-white uppercase tracking-wider border-b border-zinc-800 pb-3 flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[var(--primary)]" />
              <span>Step 4: Review Submission Summary</span>
            </h2>

            <div className="bg-[var(--input)] rounded-2xl p-6 border border-zinc-800 space-y-4 text-sm">
              <div className="flex items-start justify-between border-b border-zinc-800/80 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">{title || "Untitled Project"}</h3>
                  <p className="text-zinc-400 text-xs mt-1">{description || "No overview provided"}</p>
                </div>
                <span className="bg-yellow-400/10 text-[var(--primary)] text-xs px-3 py-1 rounded-full border border-yellow-400/20 font-bold">
                  {aspectRatio} • {videoType.replace(/_/g, " ")}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-zinc-500 block uppercase font-bold text-[10px]">Target Length:</span>
                  <span className="text-zinc-200 font-semibold text-sm">{targetDuration}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block uppercase font-bold text-[10px]">Attached Assets:</span>
                  <span className="text-[var(--primary)] font-semibold text-sm">{assets.length} file(s)</span>
                </div>
                <div>
                  <span className="text-zinc-500 block uppercase font-bold text-[10px]">Font Preference:</span>
                  <span className="text-zinc-300 font-semibold text-sm">{preferredFontStyle || "Standard clean"}</span>
                </div>
              </div>

              {musicPreference && (
                <div className="border-t border-zinc-800/80 pt-3 text-xs">
                  <span className="text-zinc-500 block uppercase font-bold text-[10px]">Music Style:</span>
                  <span className="text-zinc-300 font-medium">{musicPreference}</span>
                </div>
              )}

              {referenceLinks.length > 0 && (
                <div className="border-t border-zinc-800/80 pt-3 text-xs">
                  <span className="text-zinc-500 block uppercase font-bold text-[10px] mb-1">Reference Links:</span>
                  <ul className="text-[var(--primary)] space-y-0.5 list-disc list-inside truncate">
                    {referenceLinks.map((r, i) => (
                      <li key={i} className="truncate">{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {extraPreferences && (
                <div className="border-t border-zinc-800/80 pt-3 text-xs">
                  <span className="text-zinc-500 block uppercase font-bold text-[10px] mb-1">Extra Instructions:</span>
                  <p className="text-zinc-300">{extraPreferences}</p>
                </div>
              )}
            </div>

            <div className="bg-yellow-400/5 border border-yellow-400/20 rounded-xl p-4 flex items-center gap-3 text-xs text-zinc-300">
              <CheckCircle2 className="w-5 h-5 text-[var(--primary)] shrink-0" />
              <span>
                Once submitted, your project will be persisted to the studio database and assigned to a video editor.
              </span>
            </div>
          </div>
        )}

        {/* Form Navigation Controls */}
        <div className="border-t border-zinc-800 pt-6 flex items-center justify-between">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStep(currentStep - 1)}
              className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition border border-zinc-800"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {currentStep < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (currentStep === 1 && !title.trim()) {
                  alert("Please enter a project title");
                  return;
                }
                setCurrentStep(currentStep + 1);
              }}
              className="px-6 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition shadow-lg shadow-yellow-500/10"
            >
              <span>Continue</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-7 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition shadow-lg shadow-yellow-500/10 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <span>Submit Video Project</span>
                  <CheckCircle2 className="w-4 h-4" />
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
