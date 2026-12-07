import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { ReaderApp } from "@/components/ReaderApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let account = null;
  let displayName = "Okuyucu";

  try {
    account = await getSessionAccount();
    if (!account) {
      const sql = getSql();
      const rows = await sql<Array<{ display_name: string }>>`
        SELECT display_name FROM public.reader_accounts LIMIT 1
      `;
      displayName = rows[0]?.display_name ?? "Okuyucu";
    } else {
      displayName = account.displayName;
    }
  } catch (err) {
    console.error("Initial session check error:", err);
  }

  return <ReaderApp initialAccount={account} initialDisplayName={displayName} />;
}
