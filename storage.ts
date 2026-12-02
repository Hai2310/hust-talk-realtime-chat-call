import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';
const snapshotFile = new URL('./data/chat-snapshot.json', import.meta.url);

export async function loadSnapshot(): Promise<unknown> {
  try {
    const text = await readFile(snapshotFile, 'utf8');
    return JSON.parse(text);
  } catch (error) {
    if ((error as { code?: string } | null)?.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

export function saveSnapshot(snapshot: unknown){
    const folder = new URL('.', snapshotFile);
    const tempFile = new URL('./chat-snapshot.json.tmp', snapshotFile);
    mkdirSync(folder, { recursive: true });
    writeFileSync(tempFile, JSON.stringify(snapshot, null, 2), 'utf8');
    renameSync(tempFile, snapshotFile);
}