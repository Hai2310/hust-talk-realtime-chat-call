import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Thư mục data nằm cạnh storage.ts, dùng mặc định khi chạy trên máy.
const defaultDataDir = fileURLToPath(new URL('./data/', import.meta.url));

// Nếu CHAT_DATA_DIR có giá trị, dùng đường dẫn đã cấu hình.
const configuredDataDir = process.env.CHAT_DATA_DIR?.trim();
const dataDir = configuredDataDir
  ? resolve(configuredDataDir)
  : defaultDataDir;

const snapshotFile = join(dataDir, 'chat-snapshot.json');
const tempFile = join(dataDir, 'chat-snapshot.json.tmp');

export async function loadSnapshot(): Promise<unknown> {
  try {
    const text = await readFile(snapshotFile, 'utf8');
    return JSON.parse(text);
  } catch (error) {
    // Lần chạy đầu có thể chưa có snapshot. Server sẽ dùng dữ liệu mẫu.
    if ((error as { code?: string } | null)?.code === 'ENOENT') {
      return undefined;
    }

    throw error;
  }
}

export function saveSnapshot(snapshot: unknown) {
  mkdirSync(dataDir, { recursive: true });

  // Ghi xong file tạm rồi mới thay snapshot hiện tại.
  writeFileSync(tempFile, JSON.stringify(snapshot, null, 2), 'utf8');
  renameSync(tempFile, snapshotFile);
}