import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("agreement migration changes the minimum and only records affirmative signup choices", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
      CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT null::uuid $$;
      CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), raw_app_meta_data jsonb, raw_user_meta_data jsonb);
      CREATE TABLE public.corporate_accounts(id int);
      CREATE TABLE public.sales_settings(min_quantity int DEFAULT 20, updated_at timestamptz);
      INSERT INTO public.sales_settings(min_quantity) VALUES (20), (25);
      INSERT INTO auth.users DEFAULT VALUES;`);
    await db.exec(await readFile(new URL("../../supabase/migrations/20261203144518_membership_and_minimum_quantity.sql", import.meta.url), "utf8"));
    await db.exec("INSERT INTO sales_settings DEFAULT VALUES");
    assert.deepEqual((await db.query("SELECT min_quantity FROM sales_settings ORDER BY 1")).rows.map(r => r.min_quantity), [10, 10, 25]);
    for (const [provider, membership] of [["email", "2026-12.2"], ["email", null], ["google", "2026-12.2"]]) {
      await db.query("INSERT INTO auth.users(raw_app_meta_data,raw_user_meta_data) VALUES($1::jsonb,$2::jsonb)", [
        JSON.stringify({provider}), JSON.stringify({terms_version: "2026-12.2", membership_version: membership}),
      ]);
    }
    assert.equal((await db.query("SELECT * FROM account_agreements")).rows.length, 1);
    assert.equal((await db.query("SELECT has_table_privilege('authenticated', 'account_agreements', 'INSERT') AS allowed")).rows[0].allowed, false);
  } finally { await db.close(); }
});
