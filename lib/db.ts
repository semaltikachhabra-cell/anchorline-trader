import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!client) {
    client = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_KEY"), {
      auth: { persistSession: false },
    });
  }
  return client;
}

/** Throw on Supabase errors so a failed write never goes unnoticed. */
export function ok<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(`DB: ${res.error.message}`);
  return res.data as T;
}

export async function logRun(kind: string, okFlag: boolean, note: string) {
  await db().from("runs").insert({ kind, ok: okFlag, note: note.slice(0, 2000) });
}

export async function addCost(usd: number) {
  const day = new Date().toISOString().slice(0, 10);
  const { data } = await db().from("costs").select("*").eq("day", day).maybeSingle();
  await db()
    .from("costs")
    .upsert({
      day,
      llm_usd: Number(data?.llm_usd ?? 0) + usd,
      llm_calls: Number(data?.llm_calls ?? 0) + 1,
    });
}
