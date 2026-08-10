import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const appSourceUrl = new URL('../src/App.tsx', import.meta.url);

test('Bestie relationships are separated into two default-open disclosure groups', async () => {
  const source = await readFile(appSourceUrl, 'utf8');

  assert.match(source, /const \[isCaringForExpanded, setIsCaringForExpanded\] = useState\(true\)/);
  assert.match(source, /const \[isCaringForMeExpanded, setIsCaringForMeExpanded\] = useState\(true\)/);
  assert.match(source, /const relationshipsICareFor = bestieRelationships\.filter\(\(relationship\) => relationship\.bestie_id === supabaseUserId\)/);
  assert.match(source, /const relationshipsCaringForMe = bestieRelationships\.filter\(\(relationship\) => relationship\.user_id === supabaseUserId\)/);
  assert.match(source, /title="我在关心她"/);
  assert.match(source, /title="她在关心我"/);
  assert.match(source, /aria-expanded=\{isExpanded\}/);
  assert.match(source, /你可以看到她的 PMS \/ 经期状态/);
  assert.match(source, /她可以收到你的 PMS \/ 经期状态提醒/);
  assert.match(source, /还没有需要你关心的 Bestie/);
  assert.match(source, /还没有正在关心你的 Bestie/);
});
