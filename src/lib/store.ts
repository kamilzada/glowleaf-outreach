import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Tiny versioned key/value store.
 *  - Supabase table `kv` when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set (production).
 *  - A JSON file in .data/ otherwise (local dev). On Vercel without Supabase it is in-memory only.
 * update() is optimistic-concurrency safe: it retries if somebody else wrote in between.
 */
export interface Store {
  update<T>(key: string, fn: (cur: T | null) => T): Promise<T>;
  get<T>(key: string): Promise<T | null>;
  keys(prefix: string): Promise<string[]>;
  clear(): Promise<void>;
}

let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = chain.then(fn, fn);
  chain = p.catch(() => undefined);
  return p;
};

class LocalStore implements Store {
  private mem: Record<string, unknown> | null = null;
  private file = path.join(process.cwd(), ".data", "store.json");
  private persist = !process.env.VERCEL;

  private load(): Record<string, unknown> {
    if (this.mem) return this.mem;
    let data: Record<string, unknown> = {};
    if (this.persist) {
      try {
        data = JSON.parse(fs.readFileSync(this.file, "utf8"));
      } catch {
        data = {};
      }
    }
    this.mem = data;
    return data;
  }
  private save() {
    if (!this.persist) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.mem));
  }
  update<T>(key: string, fn: (cur: T | null) => T): Promise<T> {
    return serial(async () => {
      const d = this.load();
      const next = fn((d[key] as T) ?? null);
      d[key] = next;
      this.save();
      return next;
    });
  }
  async get<T>(key: string) {
    return (this.load()[key] as T) ?? null;
  }
  async keys(prefix: string) {
    return Object.keys(this.load()).filter((k) => k.startsWith(prefix));
  }
  async clear() {
    this.mem = {};
    this.save();
  }
}

class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}

  async update<T>(key: string, fn: (cur: T | null) => T): Promise<T> {
    for (let attempt = 0; attempt < 12; attempt++) {
      const { data, error } = await this.db.from("kv").select("value,version").eq("key", key).maybeSingle();
      if (error) throw new Error(`store read failed: ${error.message}`);
      const next = fn((data?.value as T) ?? null);
      if (!data) {
        const ins = await this.db.from("kv").insert({ key, value: next, version: 1 });
        if (!ins.error) return next;
        if (ins.error.code === "23505") continue; // someone inserted first, retry
        throw new Error(`store insert failed: ${ins.error.message}`);
      }
      const upd = await this.db
        .from("kv")
        .update({ value: next, version: data.version + 1 })
        .eq("key", key)
        .eq("version", data.version)
        .select("key");
      if (upd.error) throw new Error(`store update failed: ${upd.error.message}`);
      if (upd.data && upd.data.length > 0) return next;
      await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
    }
    throw new Error("store update conflict: too many retries");
  }
  async get<T>(key: string) {
    const { data, error } = await this.db.from("kv").select("value").eq("key", key).maybeSingle();
    if (error) throw new Error(`store read failed: ${error.message}`);
    return (data?.value as T) ?? null;
  }
  async keys(prefix: string) {
    const { data, error } = await this.db.from("kv").select("key").like("key", `${prefix}%`);
    if (error) throw new Error(`store list failed: ${error.message}`);
    return (data || []).map((r) => r.key as string);
  }
  async clear() {
    const { error } = await this.db.from("kv").delete().neq("key", "");
    if (error) throw new Error(`store clear failed: ${error.message}`);
  }
}

const g = globalThis as unknown as { __store?: Store };

export function getStore(): Store {
  if (g.__store) return g.__store;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  g.__store =
    url && key
      ? new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }))
      : new LocalStore();
  return g.__store;
}

export const usingSupabase = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
