import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Repository, Entities, Table } from "./index.ts";
// Optional remote entity adapter. The local worker intentionally uses SQLite.
// Pass the authenticated user's access token; never a service-role key.
export class SupabaseRepository implements Repository {
  client: SupabaseClient;
  constructor(
    url: string,
    key: string,
    token: string,
    public org: string,
  ) {
    this.client = createClient(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
  }
  async list<K extends Table>(table: K): Promise<Entities[K][]> {
    const { data, error } = await this.client
      .from(table)
      .select("body")
      .eq("organization_id", this.org);
    if (error) throw error;
    return data.map((r) => r.body);
  }
  async get<K extends Table>(table: K, id: string): Promise<Entities[K]> {
    const { data, error } = await this.client
      .from(table)
      .select("body")
      .eq("organization_id", this.org)
      .eq("id", id)
      .single();
    if (error) throw error;
    return data.body;
  }
  async put<K extends Table>(table: K, value: Entities[K]) {
    const { error } = await this.client
      .from(table)
      .upsert({ id: value.id, organization_id: this.org, body: value });
    if (error) throw error;
  }
}
