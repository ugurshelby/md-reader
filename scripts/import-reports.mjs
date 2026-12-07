import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

const ENV_PATH = path.resolve(process.cwd(), ".env.local");

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const map = {};
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return map;
}

function collectFiles(rootDir, baseLabel) {
  if (!fs.existsSync(rootDir)) return [];
  const results = [];
  function walk(current, relParts) {
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, [...relParts, entry.name]);
      } else {
        const ext = path.extname(entry.name).toLowerCase().replace(/^\./, "");
        if (["md", "mdx", "txt"].includes(ext)) {
          const folder = relParts.length > 0 ? `${baseLabel} / ${relParts.join(" / ")}` : baseLabel;
          const sourceKey = [baseLabel, ...relParts, entry.name].join("/");
          results.push({ fullPath, filename: entry.name, ext, folder, sourceKey });
        }
      }
    }
  }
  walk(rootDir, []);
  return results;
}

function extractTitle(markdown, fallbackFilename) {
  const match = markdown.match(/^#\s+(.+)$/m);
  if (match && match[1]) {
    return match[1].trim().replace(/\*\*/g, "");
  }
  return fallbackFilename.replace(/\.[^.]+$/, "");
}

function countWords(text) {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#*_`>\[\]()|-]/g, " ")
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

async function main() {
  const env = { ...parseEnvFile(ENV_PATH), ...process.env };
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL not found. Run `npm run db:setup` first.");
  }

  const sql = postgres(env.DATABASE_URL, { ssl: "require", prepare: false, max: 1 });

  const [account] = await sql`SELECT id, display_name FROM public.reader_accounts LIMIT 1`;
  if (!account) {
    throw new Error("No account found. Run `npm run db:setup` first.");
  }

  const files = [
    ...collectFiles(path.resolve(process.cwd(), "Trend"), "Trend"),
    ...collectFiles(path.resolve(process.cwd(), "Models"), "Models"),
  ];

  console.log(`Found ${files.length} local report files to import for "${account.display_name}"...`);

  for (const file of files) {
    const content = fs.readFileSync(file.fullPath, "utf8");
    const stat = fs.statSync(file.fullPath);
    const title = extractTitle(content, file.filename);
    const wordCount = countWords(content);
    const readingTimeMin = Math.max(1, Math.ceil(wordCount / 220));

    await sql`
      INSERT INTO public.reader_documents (
        account_id, title, filename, file_ext, mime_type, folder, source_key,
        file_size, content_text, word_count, reading_time_min
      )
      VALUES (
        ${account.id}, ${title}, ${file.filename}, ${file.ext}, 'text/markdown',
        ${file.folder}, ${file.sourceKey}, ${stat.size}, ${content},
        ${wordCount}, ${readingTimeMin}
      )
      ON CONFLICT (account_id, source_key)
      DO UPDATE SET
        title = EXCLUDED.title,
        folder = EXCLUDED.folder,
        file_size = EXCLUDED.file_size,
        content_text = EXCLUDED.content_text,
        word_count = EXCLUDED.word_count,
        reading_time_min = EXCLUDED.reading_time_min,
        updated_at = now()
    `;
    console.log(`  ✓ [${file.folder}] ${title} (${wordCount} kelime, ~${readingTimeMin} dk)`);
  }

  const [{ total }] = await sql`
    SELECT count(*)::int AS total FROM public.reader_documents WHERE account_id = ${account.id}
  `;
  console.log(`Import complete. Total documents in account: ${total}`);
  await sql.end();
}

main().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
