-- =====================================================================
-- Buli-Tipp — 0001_buli_schema.sql
-- Bundesliga-2026/27-Einzeltippspiel (konsolidiertes Schema).
--
-- Abgeleitet aus dem Secret-Squad-WM-Schema (0001–0113), aber:
--   - OHNE teams-Tabelle und ohne Partner-/Kachel-Spalten (Einzelspieler)
--   - Trigger in der GEFIXTEN Version (0111/0112: enforce_tip_lock lässt
--     System-Recalcs durch — sonst kann der Admin nach Anpfiff kein
--     Ergebnis eintragen)
--   - NEU: relegation_tips (3 Absteiger, je 5 P) + official_relegated
--   - Meister-Tipp = champion_tips (10 P), Sperre NUR aus tournament_config
--     (kein KO-Fallback wie bei der WM)
--
-- Einspielen: komplett im Supabase SQL-Editor des neuen Projekts ausführen.
-- =====================================================================

-- ---------- PROFILES (Einzelspieler) ----------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    -- Vom Admin beim Anlegen der Einladung gesetzt (wer bekommt den Link):
    real_name   TEXT,
    invite_code TEXT UNIQUE,
    -- Vom Spieler beim Beitritt gesetzt:
    username    TEXT UNIQUE,
    avatar_url  TEXT,
    login_token TEXT UNIQUE,
    joined_at   TIMESTAMPTZ,
    created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_token       ON public.profiles(login_token);
CREATE INDEX IF NOT EXISTS idx_profiles_invite_code ON public.profiles(invite_code);

-- ---------- MATCHES ----------
-- Bundesliga: round='group', group_name='Spieltag 1'…'Spieltag 34'.
-- KO-Werte bleiben im CHECK erlaubt (z. B. für Relegation später) — schadet nicht.
CREATE TABLE IF NOT EXISTS public.matches (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    group_name TEXT NOT NULL DEFAULT 'Spieltag 1',
    round TEXT NOT NULL CHECK (round IN ('group','r32','r16','qf','sf','3rd','final')),
    team_1 TEXT NOT NULL,
    team_2 TEXT NOT NULL,
    flag_1 TEXT,                                -- Logo-Pfad ("/logos/….png") oder Emoji
    flag_2 TEXT,
    match_date TIMESTAMPTZ NOT NULL,
    -- Kein GENERATED-Ausdruck: timestamptz - interval ist in Postgres nicht
    -- IMMUTABLE (42P17). Stattdessen setzt der Trigger set_locked_at die
    -- Sperrzeit bei INSERT/UPDATE (gleiches Muster wie im WM-Prod).
    locked_at TIMESTAMPTZ,
    result_1 INT,
    result_2 INT,
    stadium TEXT,
    api_fixture_id BIGINT UNIQUE,               -- OpenLigaDB matchID
    result_synced_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_matches_date  ON public.matches(match_date);
CREATE INDEX IF NOT EXISTS idx_matches_round ON public.matches(round);

-- ---------- TIPS ----------
CREATE TABLE IF NOT EXISTS public.tips (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE NOT NULL,
    tip_1 INT NOT NULL CHECK (tip_1 >= 0),
    tip_2 INT NOT NULL CHECK (tip_2 >= 0),
    points_earned INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    UNIQUE(profile_id, match_id)
);

CREATE INDEX IF NOT EXISTS idx_tips_profile ON public.tips(profile_id);
CREATE INDEX IF NOT EXISTS idx_tips_match   ON public.tips(match_id);

-- ---------- MEISTER-TIPP ----------
CREATE TABLE IF NOT EXISTS public.champion_tips (
    profile_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    champion_team TEXT NOT NULL,
    points_earned INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ---------- ABSTEIGER-TIPP (3 Klubs, je 5 P) ----------
CREATE TABLE IF NOT EXISTS public.relegation_tips (
    profile_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    team_1 TEXT NOT NULL,
    team_2 TEXT NOT NULL,
    team_3 TEXT NOT NULL,
    points_earned INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CHECK (team_1 <> team_2 AND team_1 <> team_3 AND team_2 <> team_3)
);

-- ---------- SAISON-CONFIG (Single-Row) ----------
CREATE TABLE IF NOT EXISTS public.tournament_config (
    id INT PRIMARY KEY DEFAULT 1,
    champion_lock_at TIMESTAMPTZ NOT NULL,       -- Sperre für Meister- UND Absteiger-Tipp
    official_champion TEXT,
    official_relegated TEXT[],                   -- die 3 Absteiger nach Saisonende
    CHECK (id = 1)
);

-- Saisonstart 2026/27: 1. Spieltag, Bayern–Stuttgart 28.08.2026 20:30 → Sperre 20:25.
INSERT INTO public.tournament_config (id, champion_lock_at)
VALUES (1, '2026-08-28 20:25:00+02')
ON CONFLICT (id) DO NOTHING;

-- =====================================================================
-- FUNKTIONEN + TRIGGER (gefixte Versionen)
-- =====================================================================

-- ---------- locked_at pflegen (Ersatz für Generated Column) ----------
CREATE OR REPLACE FUNCTION public.set_locked_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.locked_at := NEW.match_date - interval '5 minutes';
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

DROP TRIGGER IF EXISTS trg_set_locked_at ON public.matches;
CREATE TRIGGER trg_set_locked_at
  BEFORE INSERT OR UPDATE OF match_date ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_locked_at();

-- ---------- Punkte 4-3-2-0 ----------
CREATE OR REPLACE FUNCTION public.calc_points(tip1 INT, tip2 INT, res1 INT, res2 INT)
RETURNS INT AS $$
BEGIN
  IF res1 IS NULL OR res2 IS NULL THEN RETURN 0; END IF;
  IF tip1 = res1 AND tip2 = res2 THEN RETURN 4; END IF;
  IF (tip1 - tip2) = (res1 - res2) THEN RETURN 3; END IF;
  IF sign(tip1 - tip2) = sign(res1 - res2) THEN RETURN 2; END IF;
  RETURN 0;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = '';

-- ---------- Recalc bei Ergebnis-Eintrag (markiert sich als System-Vorgang) ----------
CREATE OR REPLACE FUNCTION public.recalc_tips_for_match() RETURNS TRIGGER AS $$
BEGIN
  PERFORM set_config('app.recalc', 'on', true);   -- nur in dieser Transaktion
  UPDATE public.tips
     SET points_earned = public.calc_points(tip_1, tip_2, NEW.result_1, NEW.result_2),
         updated_at = NOW()
   WHERE match_id = NEW.id;
  PERFORM set_config('app.recalc', 'off', true);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

DROP TRIGGER IF EXISTS trg_recalc_tips ON public.matches;
CREATE TRIGGER trg_recalc_tips
  AFTER UPDATE OF result_1, result_2 ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.recalc_tips_for_match();

-- ---------- Tipp-Sperre (lässt System-Recalcs durch — Fix aus 0111/0112) ----------
CREATE OR REPLACE FUNCTION public.enforce_tip_lock() RETURNS TRIGGER AS $$
DECLARE
  v_lock_at TIMESTAMPTZ;
BEGIN
  IF current_setting('app.recalc', true) = 'on' THEN
    RETURN NEW;                                    -- Ergebnis-Recalc nie sperren
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.tip_1 IS NOT DISTINCT FROM OLD.tip_1
     AND NEW.tip_2 IS NOT DISTINCT FROM OLD.tip_2 THEN
    RETURN NEW;                                    -- nur points_earned/updated_at geändert
  END IF;

  SELECT locked_at INTO v_lock_at FROM public.matches WHERE id = NEW.match_id;
  IF v_lock_at IS NULL THEN
    RAISE EXCEPTION 'Match % nicht gefunden', NEW.match_id;
  END IF;
  IF NOW() >= v_lock_at THEN
    RAISE EXCEPTION 'Tippen gesperrt! Die Frist endete 5 Minuten vor Anpfiff.';
  END IF;
  SELECT public.calc_points(NEW.tip_1, NEW.tip_2, result_1, result_2) INTO NEW.points_earned
    FROM public.matches WHERE id = NEW.match_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

DROP TRIGGER IF EXISTS trg_lock_tips ON public.tips;
CREATE TRIGGER trg_lock_tips
  BEFORE INSERT OR UPDATE ON public.tips
  FOR EACH ROW EXECUTE FUNCTION public.enforce_tip_lock();

-- ---------- Meister-Tipp: Sperre + One-Shot ----------
CREATE OR REPLACE FUNCTION public.enforce_champion_lock() RETURNS TRIGGER AS $$
DECLARE
  v_lock_at TIMESTAMPTZ;
  v_champion TEXT;
BEGIN
  -- Recalc-Ausnahme ZUERST (Lehre aus WM-0114): Wenn champion_team
  -- unverändert bleibt, ist es die automatische Neu-Wertung nach dem
  -- Setzen von official_champion — die muss auch nach der Sperre laufen.
  IF TG_OP = 'UPDATE' AND NEW.champion_team IS NOT DISTINCT FROM OLD.champion_team THEN
    RETURN NEW;
  END IF;

  SELECT champion_lock_at INTO v_lock_at
    FROM public.tournament_config WHERE id = 1;
  IF v_lock_at IS NULL THEN
    RAISE EXCEPTION 'tournament_config nicht initialisiert';
  END IF;
  IF NOW() >= v_lock_at THEN
    RAISE EXCEPTION 'Meister-Tipp gesperrt';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.champion_team IS DISTINCT FROM OLD.champion_team THEN
    RAISE EXCEPTION 'Meister-Tipp ist final — nicht mehr änderbar';
  END IF;
  SELECT official_champion INTO v_champion
    FROM public.tournament_config WHERE id = 1;
  NEW.points_earned := CASE
    WHEN v_champion IS NOT NULL AND v_champion = NEW.champion_team THEN 10
    ELSE 0
  END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

DROP TRIGGER IF EXISTS trg_champion_lock ON public.champion_tips;
CREATE TRIGGER trg_champion_lock
  BEFORE INSERT OR UPDATE ON public.champion_tips
  FOR EACH ROW EXECUTE FUNCTION public.enforce_champion_lock();

-- ---------- Meister-Tipps neu werten, wenn official_champion gesetzt wird ----------
CREATE OR REPLACE FUNCTION public.recalc_champion_tips() RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.champion_tips
     SET points_earned = CASE
       WHEN NEW.official_champion IS NOT NULL AND champion_team = NEW.official_champion THEN 10
       ELSE 0
     END,
         updated_at = NOW()
   WHERE profile_id IS NOT NULL;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

DROP TRIGGER IF EXISTS trg_recalc_champion ON public.tournament_config;
CREATE TRIGGER trg_recalc_champion
  AFTER UPDATE OF official_champion ON public.tournament_config
  FOR EACH ROW EXECUTE FUNCTION public.recalc_champion_tips();

-- ---------- Absteiger-Tipp: Sperre + One-Shot ----------
CREATE OR REPLACE FUNCTION public.enforce_relegation_lock() RETURNS TRIGGER AS $$
DECLARE
  v_lock_at TIMESTAMPTZ;
  v_relegated TEXT[];
  v_pts INT;
BEGIN
  -- Recalc-Ausnahme ZUERST (Lehre aus WM-0114): unveränderte Teams =
  -- reine Punkte-Neuwertung nach Setzen von official_relegated.
  IF TG_OP = 'UPDATE'
     AND NEW.team_1 IS NOT DISTINCT FROM OLD.team_1
     AND NEW.team_2 IS NOT DISTINCT FROM OLD.team_2
     AND NEW.team_3 IS NOT DISTINCT FROM OLD.team_3 THEN
    RETURN NEW;
  END IF;

  SELECT champion_lock_at, official_relegated INTO v_lock_at, v_relegated
    FROM public.tournament_config WHERE id = 1;
  IF v_lock_at IS NULL THEN
    RAISE EXCEPTION 'tournament_config nicht initialisiert';
  END IF;
  IF NOW() >= v_lock_at THEN
    RAISE EXCEPTION 'Absteiger-Tipp gesperrt';
  END IF;
  IF TG_OP = 'UPDATE'
     AND (NEW.team_1 IS DISTINCT FROM OLD.team_1
       OR NEW.team_2 IS DISTINCT FROM OLD.team_2
       OR NEW.team_3 IS DISTINCT FROM OLD.team_3) THEN
    RAISE EXCEPTION 'Absteiger-Tipp ist final — nicht mehr änderbar';
  END IF;
  -- Punkte vorausberechnen (5 P je richtigem Absteiger)
  v_pts := 0;
  IF v_relegated IS NOT NULL THEN
    IF NEW.team_1 = ANY(v_relegated) THEN v_pts := v_pts + 5; END IF;
    IF NEW.team_2 = ANY(v_relegated) THEN v_pts := v_pts + 5; END IF;
    IF NEW.team_3 = ANY(v_relegated) THEN v_pts := v_pts + 5; END IF;
  END IF;
  NEW.points_earned := v_pts;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

DROP TRIGGER IF EXISTS trg_relegation_lock ON public.relegation_tips;
CREATE TRIGGER trg_relegation_lock
  BEFORE INSERT OR UPDATE ON public.relegation_tips
  FOR EACH ROW EXECUTE FUNCTION public.enforce_relegation_lock();

-- ---------- Absteiger-Tipps neu werten, wenn official_relegated gesetzt wird ----------
CREATE OR REPLACE FUNCTION public.recalc_relegation_tips() RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.relegation_tips
     SET points_earned =
           (CASE WHEN team_1 = ANY(COALESCE(NEW.official_relegated, ARRAY[]::TEXT[])) THEN 5 ELSE 0 END)
         + (CASE WHEN team_2 = ANY(COALESCE(NEW.official_relegated, ARRAY[]::TEXT[])) THEN 5 ELSE 0 END)
         + (CASE WHEN team_3 = ANY(COALESCE(NEW.official_relegated, ARRAY[]::TEXT[])) THEN 5 ELSE 0 END),
         updated_at = NOW()
   WHERE profile_id IS NOT NULL;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

DROP TRIGGER IF EXISTS trg_recalc_relegation ON public.tournament_config;
CREATE TRIGGER trg_recalc_relegation
  AFTER UPDATE OF official_relegated ON public.tournament_config
  FOR EACH ROW EXECUTE FUNCTION public.recalc_relegation_tips();

-- =====================================================================
-- RLS (Default Deny — App spricht nur über Service-Role-API-Routes)
-- =====================================================================
ALTER TABLE public.profiles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tips              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.champion_tips     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.relegation_tips   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_config ENABLE ROW LEVEL SECURITY;

-- =====================================================================
-- STORAGE: privater Avatar-Bucket (Auslieferung über /api/avatar/*)
-- =====================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', false, 2 * 1024 * 1024, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = 2 * 1024 * 1024,
      allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];
