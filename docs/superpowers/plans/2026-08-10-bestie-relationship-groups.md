# Bestie Relationship Groups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat Bestie relationship list with two independently collapsible, direction-aware groups that remain visible when empty.

**Architecture:** Keep the Supabase response and all relationship mutations unchanged. In `SettingsModal`, derive two arrays from `bestieRelationships` using the current user ID, then render both through one small `BestieRelationshipSection` component colocated in `src/App.tsx` so the existing single-file UI structure remains intact.

**Tech Stack:** React 19, TypeScript, Tailwind CSS, lucide-react, Node.js built-in test runner

---

## File map

- Modify `src/App.tsx`: import the disclosure icon, derive relationship-direction arrays, own the two disclosure states, and render the reusable section.
- Create `tests/bestie-relationship-groups.test.mjs`: protect the direction mapping, labels, default-open state, accessibility attributes, and empty-state copy with a focused source regression test.

### Task 1: Add the failing relationship-group regression test

**Files:**
- Create: `tests/bestie-relationship-groups.test.mjs`
- Inspect: `src/App.tsx`

- [ ] **Step 1: Write the focused source regression test**

Create `tests/bestie-relationship-groups.test.mjs` with:

```js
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
  assert.match(source, /title="你在关心她"/);
  assert.match(source, /title="她在关心我"/);
  assert.match(source, /aria-expanded=\{isExpanded\}/);
  assert.match(source, /你可以看到她的 PMS \/ 经期状态/);
  assert.match(source, /她可以收到你的 PMS \/ 经期状态提醒/);
  assert.match(source, /还没有需要你关心的 Bestie/);
  assert.match(source, /还没有正在关心你的 Bestie/);
});
```

- [ ] **Step 2: Run the new test and confirm it fails for the missing UI**

Run: `node --test tests/bestie-relationship-groups.test.mjs`

Expected: FAIL because the two default-open states and direction-specific sections do not exist yet.

### Task 2: Implement the two disclosure groups

**Files:**
- Modify: `src/App.tsx:3`
- Modify: `src/App.tsx:3440-3610`
- Modify: `src/App.tsx:3945-3990`
- Test: `tests/bestie-relationship-groups.test.mjs`

- [ ] **Step 1: Import the disclosure icon**

Add `ChevronDown` to the existing `lucide-react` import:

```tsx
import { Settings, Calendar, Briefcase, Utensils, Activity, Pill, Smile, X, Check, AlertCircle, Cloud, Heart, Link2, Copy, Trash2, QrCode, RefreshCw, ChevronDown } from 'lucide-react';
```

- [ ] **Step 2: Add a colocated section component before `SettingsModal`**

```tsx
function BestieRelationshipSection({
  id,
  title,
  relationships,
  isExpanded,
  onToggle,
  direction,
  emptyMessage,
  bestieLoading,
  onDeleteBestie,
}: {
  id: string,
  title: string,
  relationships: BestieRelationshipRow[],
  isExpanded: boolean,
  onToggle: () => void,
  direction: 'i-care-for' | 'caring-for-me',
  emptyMessage: string,
  bestieLoading: boolean,
  onDeleteBestie: (relationshipId: string) => void,
}) {
  return (
    <div className="rounded-xl border border-black/5 bg-[#fcfcf9] overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        aria-controls={id}
        className="w-full px-3 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#f7f8f3] transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-medium text-gray-900">{title}</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#87A878]/12 text-[#4a6e3d]">{relationships.length} 位</span>
        </span>
        <ChevronDown className={cn('w-4 h-4 text-gray-400 transition-transform', isExpanded && 'rotate-180')} />
      </button>

      {isExpanded && (
        <div id={id} className="border-t border-black/5 px-3 py-3 space-y-2">
          {relationships.length === 0 ? (
            <p className="rounded-lg border border-dashed border-gray-200 bg-[#f7f8f3] px-3 py-3 text-xs text-gray-500 leading-relaxed">{emptyMessage}</p>
          ) : relationships.map((relationship) => {
            const isAccepted = relationship.status === 'accepted';
            const displayUserId = direction === 'i-care-for' ? relationship.user_id : relationship.bestie_id;
            const relationshipMessage = direction === 'i-care-for'
              ? isAccepted ? '你可以看到她的 PMS / 经期状态' : '对方的邀请待接受'
              : isAccepted ? '她可以收到你的 PMS / 经期状态提醒' : '邀请待接受';

            return (
              <div key={relationship.id} className="flex items-center justify-between gap-3 rounded-xl border border-black/5 bg-white px-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{getBestieDisplayName(displayUserId)}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{relationshipMessage}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={cn('text-[10px] px-2 py-1 rounded-full', isAccepted ? 'bg-[#87A878]/12 text-[#4a6e3d]' : 'bg-amber-50 text-amber-700')}>
                    {isAccepted ? '已连接' : '待接受'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteBestie(relationship.id)}
                    disabled={bestieLoading}
                    className="p-1.5 rounded-full bg-gray-100 text-gray-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    aria-label={`删除 ${getBestieDisplayName(displayUserId)} 的 Bestie 关系`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Add default-open state and derive both direction arrays in `SettingsModal`**

Place beside the existing `step` state:

```tsx
const [isCaringForExpanded, setIsCaringForExpanded] = useState(true);
const [isCaringForMeExpanded, setIsCaringForMeExpanded] = useState(true);
```

Place beside `canInviteBestie`:

```tsx
const relationshipsICareFor = bestieRelationships.filter((relationship) => relationship.bestie_id === supabaseUserId);
const relationshipsCaringForMe = bestieRelationships.filter((relationship) => relationship.user_id === supabaseUserId);
```

- [ ] **Step 4: Replace the flat relationship list with both sections**

```tsx
<div className="space-y-2">
  <BestieRelationshipSection
    id="besties-i-care-for"
    title="你在关心她"
    relationships={relationshipsICareFor}
    isExpanded={isCaringForExpanded}
    onToggle={() => setIsCaringForExpanded((expanded) => !expanded)}
    direction="i-care-for"
    emptyMessage="还没有需要你关心的 Bestie。收到邀请并绑定后，她会出现在这里。"
    bestieLoading={bestieLoading}
    onDeleteBestie={onDeleteBestie}
  />
  <BestieRelationshipSection
    id="besties-caring-for-me"
    title="她在关心我"
    relationships={relationshipsCaringForMe}
    isExpanded={isCaringForMeExpanded}
    onToggle={() => setIsCaringForMeExpanded((expanded) => !expanded)}
    direction="caring-for-me"
    emptyMessage="还没有正在关心你的 Bestie。你可以通过下方链接或二维码邀请她。"
    bestieLoading={bestieLoading}
    onDeleteBestie={onDeleteBestie}
  />
</div>
```

- [ ] **Step 5: Run the focused test**

Run: `node --test tests/bestie-relationship-groups.test.mjs`

Expected: 1 test passes, 0 tests fail.

- [ ] **Step 6: Commit the tested feature**

```powershell
git add -- src/App.tsx tests/bestie-relationship-groups.test.mjs
git commit -m "feat: group Besties by relationship direction"
```

Expected: the commit contains only `src/App.tsx` and `tests/bestie-relationship-groups.test.mjs`.

### Task 3: Run full regression verification

**Files:**
- Verify: `src/App.tsx`
- Verify: `tests/bestie-relationship-groups.test.mjs`
- Verify: `tests/bestie-invite-regression.test.mjs`

- [ ] **Step 1: Run all Node regression tests**

Run: `npm.cmd test`

Expected: all tests pass, including the invite RPC regression and the new relationship-group regression.

- [ ] **Step 2: Run the TypeScript check**

Run: `npm.cmd run lint`

Expected: TypeScript exits with code 0 and reports no errors.

- [ ] **Step 3: Run the production build**

Run: `npm.cmd run build`

Expected: Vite produces `dist/` successfully with no build errors.

- [ ] **Step 4: Inspect the final diff and repository state**

Run:

```powershell
git show --stat --oneline HEAD
git status --short
```

Expected: the feature commit includes only the planned app and test files. Pre-existing unrelated working-tree changes remain untouched.
