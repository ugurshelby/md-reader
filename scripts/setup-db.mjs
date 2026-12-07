import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import postgres from "postgres";

const PROJECT_REF = "rxbqnfhccittlwfsgwca";
const ENV_PATH = path.resolve(process.cwd(), ".env.local");

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const map = {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    map[key] = val;
  }
  return map;
}

function upsertEnvVar(filePath, key, value) {
  let content = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  const regex = new RegExp(`^${key}=.*$`, "m");
  if (regex.test(content)) {
    content = content.replace(regex, `${key}=${value}`);
  } else {
    if (content.length > 0 && !content.endsWith("\n")) content += "\n";
    content += `${key}=${value}\n`;
  }
  fs.writeFileSync(filePath, content, "utf8");
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pin, salt, 64).toString("hex");
  return { salt, hash };
}

async function discoverDatabaseUrl(env) {
  if (env.DATABASE_URL) {
    const sql = postgres(env.DATABASE_URL, {
      ssl: "require",
      prepare: false,
      connect_timeout: 8,
      max: 1,
    });
    try {
      await sql`SELECT 1`;
      return { url: env.DATABASE_URL, sql };
    } catch (err) {
      await sql.end({ timeout: 2 }).catch(() => {});
      console.warn("Existing DATABASE_URL failed, trying auto-discovery:", err.message);
    }
  }

  const password = env.DATABASE_PASSWORD || process.env.DATABASE_PASSWORD;
  if (!password) {
    throw new Error("Missing DATABASE_URL and DATABASE_PASSWORD in .env.local");
  }

  const encodedPw = encodeURIComponent(password);
  const candidates = [];

  // AWS eu-central-1 first (matches IPv6 prefix 2a05:d014), then other common Supabase regions
  const regions = [
    "eu-central-1",
    "eu-west-1",
    "eu-west-2",
    "eu-west-3",
    "eu-north-1",
    "us-east-1",
    "us-west-1",
    "ap-southeast-1",
  ];

  for (const prefix of ["aws-0", "aws-1"]) {
    for (const region of regions) {
      candidates.push(
        `postgresql://postgres.${PROJECT_REF}:${encodedPw}@${prefix}-${region}.pooler.supabase.com:6543/postgres`
      );
    }
  }
  // Direct host fallback (IPv6)
  candidates.push(
    `postgresql://postgres:${encodedPw}@db.${PROJECT_REF}.supabase.co:5432/postgres`
  );

  for (const url of candidates) {
    const hostLabel = url.split("@")[1]?.split("/")[0];
    const sql = postgres(url, {
      ssl: "require",
      prepare: false,
      connect_timeout: 5,
      max: 1,
    });
    try {
      await sql`SELECT 1`;
      console.log(`Connected via ${hostLabel}`);
      return { url, sql };
    } catch (err) {
      await sql.end({ timeout: 1 }).catch(() => {});
      const msg = err?.message || "";
      if (msg.includes("password authentication failed")) {
        throw new Error(`Password rejected on ${hostLabel}: ${msg}`);
      }
    }
  }

  throw new Error("Could not connect to Supabase Postgres on any pooler region.");
}

async function main() {
  const env = { ...parseEnvFile(ENV_PATH), ...process.env };
  const { url, sql } = await discoverDatabaseUrl(env);

  if (!env.DATABASE_URL || env.DATABASE_URL !== url) {
    upsertEnvVar(ENV_PATH, "DATABASE_URL", url);
    console.log("Saved DATABASE_URL to .env.local");
  }

  if (!env.SESSION_SECRET) {
    const secret = crypto.randomBytes(32).toString("hex");
    upsertEnvVar(ENV_PATH, "SESSION_SECRET", secret);
    console.log("Generated SESSION_SECRET in .env.local");
  }

  console.log("Applying schema to Supabase Postgres...");

  await sql.unsafe(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE OR REPLACE FUNCTION public.reader_set_updated_at()
    RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = ''
    AS $$
    BEGIN
      NEW.updated_at = now();
      RETURN NEW;
    END;
    $$;

    CREATE TABLE IF NOT EXISTS public.reader_accounts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      display_name text NOT NULL DEFAULT 'Ömer',
      pin_hash text NOT NULL,
      pin_salt text NOT NULL,
      settings jsonb NOT NULL DEFAULT '{
        "theme": "dark",
        "fontFamily": "sans",
        "fontSize": 17,
        "lineHeight": 1.72,
        "maxWidth": 760,
        "focusMode": false,
        "showToc": true,
        "showHighlightBadges": true
      }'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS public.reader_documents (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      account_id uuid NOT NULL REFERENCES public.reader_accounts(id) ON DELETE CASCADE,
      title text NOT NULL,
      filename text NOT NULL,
      file_ext text NOT NULL,
      mime_type text NOT NULL DEFAULT 'text/markdown',
      folder text NOT NULL DEFAULT 'Genel',
      source_key text,
      file_size integer NOT NULL DEFAULT 0,
      content_text text NOT NULL DEFAULT '',
      content_html text,
      structured_data jsonb,
      word_count integer NOT NULL DEFAULT 0,
      reading_time_min integer NOT NULL DEFAULT 1,
      reading_progress real NOT NULL DEFAULT 0,
      is_starred boolean NOT NULL DEFAULT false,
      last_opened_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (account_id, source_key)
    );

    CREATE TABLE IF NOT EXISTS public.reader_document_blobs (
      document_id uuid PRIMARY KEY REFERENCES public.reader_documents(id) ON DELETE CASCADE,
      data bytea NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS public.reader_highlights (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      account_id uuid NOT NULL REFERENCES public.reader_accounts(id) ON DELETE CASCADE,
      document_id uuid NOT NULL REFERENCES public.reader_documents(id) ON DELETE CASCADE,
      quote_text text NOT NULL,
      prefix_text text NOT NULL DEFAULT '',
      suffix_text text NOT NULL DEFAULT '',
      color text NOT NULL DEFAULT 'amber',
      style text NOT NULL DEFAULT 'highlight' CHECK (style IN ('highlight', 'underline')),
      note text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS public.reader_notes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      account_id uuid NOT NULL REFERENCES public.reader_accounts(id) ON DELETE CASCADE,
      document_id uuid REFERENCES public.reader_documents(id) ON DELETE SET NULL,
      title text NOT NULL DEFAULT 'Yeni Not',
      content text NOT NULL DEFAULT '',
      tags text[] NOT NULL DEFAULT '{}'::text[],
      is_pinned boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    -- Indexes on foreign keys and common filter/sort paths
    CREATE INDEX IF NOT EXISTS idx_reader_documents_account_folder
      ON public.reader_documents (account_id, folder, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reader_documents_account_opened
      ON public.reader_documents (account_id, last_opened_at DESC NULLS LAST);
    CREATE INDEX IF NOT EXISTS idx_reader_highlights_document
      ON public.reader_highlights (document_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_reader_highlights_account
      ON public.reader_highlights (account_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reader_notes_account
      ON public.reader_notes (account_id, is_pinned DESC, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reader_notes_document
      ON public.reader_notes (document_id) WHERE document_id IS NOT NULL;

    -- Updated-at triggers
    DROP TRIGGER IF EXISTS trg_reader_accounts_updated ON public.reader_accounts;
    CREATE TRIGGER trg_reader_accounts_updated
      BEFORE UPDATE ON public.reader_accounts
      FOR EACH ROW EXECUTE FUNCTION public.reader_set_updated_at();

    DROP TRIGGER IF EXISTS trg_reader_documents_updated ON public.reader_documents;
    CREATE TRIGGER trg_reader_documents_updated
      BEFORE UPDATE ON public.reader_documents
      FOR EACH ROW EXECUTE FUNCTION public.reader_set_updated_at();

    DROP TRIGGER IF EXISTS trg_reader_highlights_updated ON public.reader_highlights;
    CREATE TRIGGER trg_reader_highlights_updated
      BEFORE UPDATE ON public.reader_highlights
      FOR EACH ROW EXECUTE FUNCTION public.reader_set_updated_at();

    DROP TRIGGER IF EXISTS trg_reader_notes_updated ON public.reader_notes;
    CREATE TRIGGER trg_reader_notes_updated
      BEFORE UPDATE ON public.reader_notes
      FOR EACH ROW EXECUTE FUNCTION public.reader_set_updated_at();

    -- Security: Enable RLS and revoke public Data API access (server accesses via Postgres directly)
    ALTER TABLE public.reader_accounts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.reader_documents ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.reader_document_blobs ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.reader_highlights ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.reader_notes ENABLE ROW LEVEL SECURITY;

    REVOKE ALL ON public.reader_accounts FROM anon, authenticated;
    REVOKE ALL ON public.reader_documents FROM anon, authenticated;
    REVOKE ALL ON public.reader_document_blobs FROM anon, authenticated;
    REVOKE ALL ON public.reader_highlights FROM anon, authenticated;
    REVOKE ALL ON public.reader_notes FROM anon, authenticated;
  `);

  const existing = await sql`SELECT id, display_name FROM public.reader_accounts LIMIT 1`;
  if (existing.length === 0) {
    const defaultPin = env.READER_DEFAULT_PIN || "2026";
    const { salt, hash } = hashPin(defaultPin);
    const [created] = await sql`
      INSERT INTO public.reader_accounts (display_name, pin_hash, pin_salt)
      VALUES ('Ömer', ${hash}, ${salt})
      RETURNING id, display_name
    `;
    console.log(`Created personal account "${created.display_name}" (${created.id}) with PIN ${defaultPin}`);

    // Seed one helpful welcome note in the notebook
    await sql`
      INSERT INTO public.reader_notes (account_id, title, content, tags, is_pinned)
      VALUES (
        ${created.id},
        'Reader Başlangıç Notu',
        ${"## Hoş Geldin\n\n- **Metin seç:** Herhangi bir raporda metni seçtiğinde açılan yüzen araç çubuğuyla **vurgula**, **altını çiz** veya doğrudan **not ekle**.\n- **Dosya yükle:** `.md`, `.docx`, `.pdf`, `.xlsx`, `.xls`, `.csv` ve `.txt` dosyalarını sürükle-bırak ile kütüphanene ekleyebilirsin.\n- **Kısayollar:** `Ctrl/Cmd + K` ile tüm raporlarda hızlı ara, `F` ile odak moduna geç.\n- **PIN:** Ayarlar panelinden kişisel PIN kodunu dilediğin zaman değiştirebilirsin."},
        ARRAY['rehber', 'reader'],
        true
      )
    `;
  } else {
    console.log(`Personal account already exists: "${existing[0].display_name}" (${existing[0].id})`);
  }

  await sql.end();
  console.log("Database setup complete.");
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
