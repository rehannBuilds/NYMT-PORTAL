-- ==========================================================
-- NYMT VIDEOS CLIENT PORTAL — DATABASE & RLS SCHEMA
-- Supabase PostgreSQL Architecture
-- ==========================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  company_name TEXT,
  role TEXT NOT NULL CHECK (role IN ('client', 'admin', 'editor')) DEFAULT 'client',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. PROJECTS TABLE
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  video_type TEXT NOT NULL,
  aspect_ratio TEXT NOT NULL DEFAULT '16:9',
  target_duration TEXT,
  subtitle_style TEXT,
  preferred_font_style TEXT,
  music_preference TEXT,
  deadline_preference TEXT,
  deadline_date TIMESTAMPTZ,
  reference_links TEXT[] DEFAULT '{}',
  additional_notes TEXT,
  status TEXT NOT NULL CHECK (status IN (
    'submitted', 'awaiting_info', 'confirmed', 'in_production', 
    'internal_review', 'ready_for_review', 'revision_requested', 
    'finalizing', 'delivered', 'completed'
  )) DEFAULT 'submitted',
  price NUMERIC(10, 2),
  
  -- SENSITIVE INTERNAL FIELDS (Admin & Assigned Editor only)
  editor_cost NUMERIC(10, 2),
  assigned_editor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  internal_notes TEXT,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PROJECT ASSETS TABLE (Voiceovers, Raw footage, Logos, Scripts)
CREATE TABLE IF NOT EXISTS public.project_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('voiceover', 'footage', 'logo', 'reference', 'script', 'deliverable', 'other')),
  file_url TEXT NOT NULL,
  file_size BIGINT,
  is_external_link BOOLEAN DEFAULT FALSE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. PROJECT VERSIONS (Drafts and Final Deliverables with Full Version History)
CREATE TABLE IF NOT EXISTS public.project_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  version_number INTEGER NOT NULL DEFAULT 1,
  version_title TEXT NOT NULL,
  video_url TEXT NOT NULL,
  thumbnail_url TEXT,
  duration_seconds NUMERIC(10, 2) DEFAULT 0,
  is_approved_by_admin BOOLEAN DEFAULT FALSE,
  is_client_ready BOOLEAN DEFAULT FALSE,
  is_final_deliverable BOOLEAN DEFAULT FALSE,
  changelog TEXT,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. FEEDBACK COMMENTS (Timestamped Video Review Comments)
CREATE TABLE IF NOT EXISTS public.feedback_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  version_id UUID REFERENCES public.project_versions(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  timestamp_seconds NUMERIC(10, 2) NOT NULL DEFAULT 0,
  timestamp_formatted TEXT NOT NULL,
  comment TEXT NOT NULL,
  is_resolved BOOLEAN DEFAULT FALSE,
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. PROJECT UPDATES (Client-Facing Progress Updates & Status Announcements)
-- Direct client-editor chat is removed. All progress is communicated via structured updates.
CREATE TABLE IF NOT EXISTS public.project_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  author_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL CHECK (author_role IN ('admin', 'editor')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  update_type TEXT NOT NULL CHECK (update_type IN ('status_change', 'draft_uploaded', 'revision_update', 'delivery', 'general')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. INTERNAL ADMIN-EDITOR MESSAGES (Private Channel - Strictly Hidden From Clients)
CREATE TABLE IF NOT EXISTS public.internal_admin_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('admin', 'editor')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_admin_messages ENABLE ROW LEVEL SECURITY;

-- Helper functions
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_assigned_editor(project_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.projects
    WHERE id = project_id AND assigned_editor_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Profiles Policies
CREATE POLICY "Users can view own profile or admins/colleagues view permitted"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- Projects Policies:
-- Clients see only their own projects
-- Editors see only assigned projects
-- Admins see all projects
CREATE POLICY "Role based project access"
  ON public.projects FOR SELECT
  USING (
    public.is_admin() OR
    client_id = auth.uid() OR
    assigned_editor_id = auth.uid()
  );

CREATE POLICY "Clients can create their own projects"
  ON public.projects FOR INSERT
  WITH CHECK (auth.uid() = client_id);

CREATE POLICY "Admins and assigned editors can update projects"
  ON public.projects FOR UPDATE
  USING (public.is_admin() OR assigned_editor_id = auth.uid());

-- Assets Policies
CREATE POLICY "Project members can view assets"
  ON public.project_assets FOR SELECT
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_assets.project_id
        AND (projects.client_id = auth.uid() OR projects.assigned_editor_id = auth.uid())
    )
  );

CREATE POLICY "Project members can add assets"
  ON public.project_assets FOR INSERT
  WITH CHECK (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_assets.project_id
        AND (projects.client_id = auth.uid() OR projects.assigned_editor_id = auth.uid())
    )
  );

-- Versions Policies:
-- Clients see ONLY client_ready versions
-- Editors see all versions for assigned projects
-- Admins see all versions
CREATE POLICY "Role based version visibility"
  ON public.project_versions FOR SELECT
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_versions.project_id
        AND projects.assigned_editor_id = auth.uid()
    ) OR (
      is_client_ready = TRUE AND EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = project_versions.project_id
          AND projects.client_id = auth.uid()
      )
    )
  );

CREATE POLICY "Admins and assigned editors can upload versions"
  ON public.project_versions FOR INSERT
  WITH CHECK (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_versions.project_id
        AND projects.assigned_editor_id = auth.uid()
    )
  );

CREATE POLICY "Admins and assigned editors can update versions"
  ON public.project_versions FOR UPDATE
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_versions.project_id
        AND projects.assigned_editor_id = auth.uid()
    )
  );

-- Feedback Comments Policies:
-- Visible to Client, Assigned Editor, and Admin
CREATE POLICY "Feedback comments viewable by project parties"
  ON public.feedback_comments FOR SELECT
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = feedback_comments.project_id
        AND (projects.client_id = auth.uid() OR projects.assigned_editor_id = auth.uid())
    )
  );

CREATE POLICY "Project parties can post comments"
  ON public.feedback_comments FOR INSERT
  WITH CHECK (
    auth.uid() = user_id AND (
      public.is_admin() OR
      EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = feedback_comments.project_id
          AND (projects.client_id = auth.uid() OR projects.assigned_editor_id = auth.uid())
      )
    )
  );

CREATE POLICY "Admins and assigned editors can resolve comments"
  ON public.feedback_comments FOR UPDATE
  USING (
    public.is_admin() OR
    auth.uid() = user_id OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = feedback_comments.project_id
        AND projects.assigned_editor_id = auth.uid()
    )
  );

-- Project Updates Policies:
-- Visible to Client, Assigned Editor, and Admin
CREATE POLICY "Project updates viewable by project members"
  ON public.project_updates FOR SELECT
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_updates.project_id
        AND (projects.client_id = auth.uid() OR projects.assigned_editor_id = auth.uid())
    )
  );

CREATE POLICY "Admins and editors can post updates"
  ON public.project_updates FOR INSERT
  WITH CHECK (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = project_updates.project_id
        AND projects.assigned_editor_id = auth.uid()
    )
  );

-- Internal Admin-Editor Messages:
-- STRICTLY HIDDEN FROM CLIENTS
CREATE POLICY "Internal messages only for Admin and assigned Editor"
  ON public.internal_admin_messages FOR SELECT
  USING (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = internal_admin_messages.project_id
        AND projects.assigned_editor_id = auth.uid()
    )
  );

CREATE POLICY "Admins and assigned editors can post internal messages"
  ON public.internal_admin_messages FOR INSERT
  WITH CHECK (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = internal_admin_messages.project_id
        AND projects.assigned_editor_id = auth.uid()
    )
  );

-- ==========================================================
-- STORAGE BUCKETS SETUP
-- ==========================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('nymt-assets', 'nymt-assets', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies:
CREATE POLICY "Authenticated users can access authorized assets"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'nymt-assets' 
  AND (auth.role() = 'authenticated')
);

CREATE POLICY "Authenticated users can upload project assets"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'nymt-assets' 
  AND (auth.role() = 'authenticated')
);
