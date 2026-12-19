import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'
export async function database() {
  const db = new PGlite()
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;')
  for (const file of (await readdir('supabase/migrations')).sort()) {
    if (file.endsWith('.sql')) await db.exec(await readFile('supabase/migrations/' + file, 'utf8'))
  }
  const rpc = async (op, p = {}) =>
    (await db.query('select public.waitlist_api($1,$2::jsonb) result', [op, JSON.stringify(p)])).rows[0]
      .result
  return { db, rpc }
}
