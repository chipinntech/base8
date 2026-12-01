import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { supabaseAdmin, isSupabaseConfigured } from './supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const BUCKET_NAME = 'base8-state';
const STATE_KEY = 'db.json';

const DEFAULT_DB = {
  customers: [],
  groups: [],
  users: [],
  clickEvents: [],
};

let memoryDb = null;
let isSyncing = false;
let needsSync = false;
let activeSyncPromise = null;

function hydrateDefaults(db) {
  if (!db || typeof db !== 'object') return structuredClone(DEFAULT_DB);
  if (!Array.isArray(db.customers)) db.customers = [];
  if (!Array.isArray(db.groups)) db.groups = [];
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.clickEvents)) db.clickEvents = [];
  return db;
}

function readLocalDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = structuredClone(DEFAULT_DB);
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    return hydrateDefaults(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

function writeLocalDb(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

async function ensureBucket() {
  if (!isSupabaseConfigured || !supabaseAdmin) return false;
  try {
    const { error } = await supabaseAdmin.storage.createBucket(BUCKET_NAME, {
      public: false,
    });
    if (error && !String(error.message || '').toLowerCase().includes('already exists')) {
      console.warn('[Store] Supabase bucket notice:', error.message);
    }
    return true;
  } catch (err) {
    console.warn('[Store] ensureBucket error:', err.message);
    return false;
  }
}

async function uploadToSupabase(snapshotJson) {
  if (!isSupabaseConfigured || !supabaseAdmin) return;
  const { error } = await supabaseAdmin.storage
    .from(BUCKET_NAME)
    .upload(STATE_KEY, Buffer.from(snapshotJson, 'utf-8'), {
      contentType: 'application/json',
      upsert: true,
    });
  if (error) {
    throw error;
  }
}

function scheduleSupabaseSync() {
  if (!isSupabaseConfigured || !supabaseAdmin) return;
  needsSync = true;
  if (isSyncing) return;

  isSyncing = true;
  activeSyncPromise = (async () => {
    try {
      while (needsSync) {
        needsSync = false;
        const snapshot = JSON.stringify(memoryDb || readLocalDb(), null, 2);
        try {
          await uploadToSupabase(snapshot);
        } catch (err) {
          console.error('[Store] Supabase upload error:', err.message);
        }
      }
    } finally {
      isSyncing = false;
      activeSyncPromise = null;
    }
  })();
}

/**
 * Hydrates in-memory and local cache from Supabase Storage on server startup.
 * Ensures data survives Render restarts, sleeps, and redeployments.
 */
export async function initDb() {
  const localBaseline = readLocalDb();
  memoryDb = localBaseline;

  if (!isSupabaseConfigured || !supabaseAdmin) {
    console.log('[Store] Supabase not configured; using local db.json only.');
    return memoryDb;
  }

  try {
    await ensureBucket();
    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET_NAME)
      .download(STATE_KEY);

    if (!error && data) {
      const text = await data.text();
      const parsed = hydrateDefaults(JSON.parse(text));
      memoryDb = parsed;
      writeLocalDb(parsed);
      console.log(
        `[Store] Hydrated ${parsed.customers.length} stores from Supabase cloud storage.`
      );
      return memoryDb;
    }

    // First-time seed: upload local baseline to Supabase Storage
    const baselineJson = JSON.stringify(localBaseline, null, 2);
    await uploadToSupabase(baselineJson);
    console.log('[Store] Seeded Supabase cloud storage with initial db.json.');
  } catch (err) {
    console.warn('[Store] initDb cloud sync warning (using local fallback):', err.message);
  }

  return memoryDb;
}

export function readDb() {
  if (!memoryDb) {
    memoryDb = readLocalDb();
  }
  return memoryDb;
}

export function writeDb(data) {
  memoryDb = hydrateDefaults(data);
  if (!isSupabaseConfigured || !supabaseAdmin) {
    writeLocalDb(memoryDb);
    return;
  }
  scheduleSupabaseSync();
}

export async function saveDb(data) {
  memoryDb = hydrateDefaults(data);
  if (!isSupabaseConfigured || !supabaseAdmin) {
    writeLocalDb(memoryDb);
    return;
  }
  scheduleSupabaseSync();
  await flushDbSync();
}

export async function flushDbSync() {
  if (activeSyncPromise) {
    await activeSyncPromise;
  }
}
