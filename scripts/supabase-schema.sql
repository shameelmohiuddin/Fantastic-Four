-- Run this once in Supabase Dashboard -> SQL Editor

CREATE TABLE IF NOT EXISTS public.reports (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  issue TEXT NOT NULL,
  category TEXT NOT NULL,
  urgency TEXT NOT NULL,
  urgency_reason TEXT DEFAULT '',
  location TEXT DEFAULT '',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  department TEXT DEFAULT '',
  evidence TEXT DEFAULT '',
  visible_evidence JSONB DEFAULT '[]'::jsonb,
  user_claims JSONB DEFAULT '[]'::jsonb,
  uncertain JSONB DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'Submitted',
  report_count INTEGER DEFAULT 1,
  photo_url TEXT DEFAULT '',
  evidence_gallery JSONB DEFAULT '[]'::jsonb,
  duplicate_reasons JSONB DEFAULT '[]'::jsonb,
  priority_score INTEGER DEFAULT 50,
  priority_reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Allow Express backend (using publishable key) to read/write for hackathon demo
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all on reports" ON public.reports;
CREATE POLICY "Allow all on reports" ON public.reports FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all on users" ON public.users;
CREATE POLICY "Allow all on users" ON public.users FOR ALL USING (true) WITH CHECK (true);
