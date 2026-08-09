import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const migrationsDirectory = new URL('../supabase/migrations/', import.meta.url);
const appSourceUrl = new URL('../src/App.tsx', import.meta.url);

test('latest Bestie invite RPC targets the named unique constraint', async () => {
  const migrationNames = (await readdir(migrationsDirectory))
    .filter((name) => name.endsWith('.sql'))
    .sort();
  const migrations = await Promise.all(
    migrationNames.map(async (name) => ({
      name,
      sql: await readFile(new URL(name, migrationsDirectory), 'utf8'),
    })),
  );
  const latestRpcMigration = migrations
    .filter(({ sql }) => sql.includes('create or replace function public.accept_bestie_invite'))
    .at(-1);

  assert.ok(latestRpcMigration, 'accept_bestie_invite migration is missing');
  assert.match(
    latestRpcMigration.sql,
    /on conflict on constraint bestie_relationships_unique_pair/i,
    `${latestRpcMigration.name} must avoid ambiguous PL/pgSQL output-column names`,
  );
  assert.doesNotMatch(latestRpcMigration.sql, /on conflict\s*\(\s*user_id\s*,\s*bestie_id\s*\)/i);
  assert.match(latestRpcMigration.sql, /revoke all on function public\.accept_bestie_invite\(uuid\) from public/i);
  assert.match(latestRpcMigration.sql, /revoke execute on function public\.accept_bestie_invite\(uuid\) from anon/i);
  assert.match(latestRpcMigration.sql, /grant execute on function public\.accept_bestie_invite\(uuid\) to authenticated/i);
});

test('failed automatic invite acceptance keeps the pending invite for retry', async () => {
  const source = await readFile(appSourceUrl, 'utf8');

  assert.match(
    source,
    /const accepted = await acceptBestieInviteById\(inviterId\);\s*if \(!accepted \|\| cancelled\) return;\s*localStorage\.removeItem\(BESTIE_INVITE_STORAGE_KEY\)/s,
  );
});
