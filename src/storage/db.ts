import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { SchoolDatabaseSnapshot } from '../types/school';
import { normalizeSchoolSnapshot } from '../data/defaults';

interface PbSchoolDB extends DBSchema {
  app_state: {
    key: string;
    value: SchoolDatabaseSnapshot;
  };
}

const DB_NAME = 'pb_school_routine_sqlite_store';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const PRIMARY_KEY = 'school_snapshot_v1';
const LOCAL_STORAGE_MIRROR_KEY = 'pb_school_routine_mirror_v1';

let dbPromise: Promise<IDBPDatabase<PbSchoolDB>> | null = null;

async function getDb(): Promise<IDBPDatabase<PbSchoolDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PbSchoolDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

export async function loadSnapshotFromStorage(): Promise<SchoolDatabaseSnapshot | null> {
  try {
    const db = await getDb();
    const record = await db.get(STORE_NAME, PRIMARY_KEY);
    if (record) return normalizeSchoolSnapshot(record);
  } catch (err) {
    console.warn('IndexedDB read failed, checking local mirror:', err);
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_MIRROR_KEY);
    if (raw) return normalizeSchoolSnapshot(JSON.parse(raw) as SchoolDatabaseSnapshot);
  } catch {
    // Ignore storage parse fallback error
  }
  return null;
}

export async function saveSnapshotToStorage(snapshot: SchoolDatabaseSnapshot): Promise<void> {
  const stamped: SchoolDatabaseSnapshot = {
    ...snapshot,
    updatedAt: new Date().toISOString(),
  };

  try {
    const db = await getDb();
    await db.put(STORE_NAME, stamped, PRIMARY_KEY);
  } catch (err) {
    console.warn('IndexedDB write failed:', err);
  }

  try {
    localStorage.setItem(LOCAL_STORAGE_MIRROR_KEY, JSON.stringify(stamped));
  } catch {
    // Ignore localStorage quota overflow if large custom logo exists
  }
}

export function validateBackupSnapshot(data: unknown): data is SchoolDatabaseSnapshot {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<SchoolDatabaseSnapshot>;
  return (
    typeof candidate.profile === 'object' &&
    candidate.profile !== null &&
    Array.isArray(candidate.teachers) &&
    Array.isArray(candidate.subjects) &&
    Array.isArray(candidate.routineSlots)
  );
}

export async function exportBackupJsonFile(snapshot: SchoolDatabaseSnapshot): Promise<{
  success: boolean;
  message: string;
}> {
  const fileName = `PB_School_Routine_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  const jsonContent = JSON.stringify(snapshot, null, 2);

  if (Capacitor.isNativePlatform()) {
    try {
      const writeRes = await Filesystem.writeFile({
        path: fileName,
        data: jsonContent,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'PB School Routine Backup',
        text: 'Offline backup file for PB School Routine.',
        url: writeRes.uri,
        dialogTitle: 'Save or Share School Routine Backup',
      });
      return { success: true, message: `Saved & ready to share: ${fileName}` };
    } catch (err) {
      return {
        success: false,
        message: `Native backup export failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      };
    }
  }

  // Web / PWA fallback
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return { success: true, message: `Downloaded ${fileName}` };
}
