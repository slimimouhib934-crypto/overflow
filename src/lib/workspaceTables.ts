import { supabase } from './supabase';
import { projectWorkspace, TABLES, type WorkspaceRecords } from './workspaceProjection';

const CHUNK = 100;
function chunks<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) result.push(items.slice(i, i + CHUNK));
  return result;
}

// Keep the existing snapshot as the recovery copy. Write parents before
// children, then remove only records present in the previous workspace.
export async function saveWorkspaceTables(
  current: WorkspaceRecords, previous: WorkspaceRecords | null, org: string, store: string,
) {
  const next = await projectWorkspace(current, org, store);
  const before = previous ? await projectWorkspace(previous, org, store) : null;
  for (const table of TABLES) {
    for (const batch of chunks(next[table])) {
      const { error } = await supabase.from(table).upsert(batch, { onConflict: 'id' });
      if (error) throw new Error(table + ': ' + error.message);
    }
  }
  if (!before) return;
  for (const table of [...TABLES].reverse()) {
    const retained = new Set(next[table].map((row) => row.id as string));
    const removed = before[table].map((row) => row.id as string).filter((id) => !retained.has(id));
    for (const batch of chunks(removed)) {
      const { error } = await supabase.from(table).delete().eq('organization_id', org).in('id', batch);
      if (error) throw new Error(table + ': ' + error.message);
    }
  }
}
