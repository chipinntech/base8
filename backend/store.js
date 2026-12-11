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
  // Write a temp file and swap it in, so a crash mid-write never leaves half a database
  const tmp = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, DB_PATH);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isNotFound(error) {
  const status = Number(error?.statusCode || error?.status || error?.originalError?.status || 0);
  const msg = String(error?.message || '').toLowerCase();
  return status === 404 || status === 400 && msg.includes('not found') || msg.includes('object not found') || msg === 'not found';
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
      let failures = 0;
      while (needsSync) {
        needsSync = false;
        // The upload always sends the newest state, so a save made during an upload is picked up next round
        const snapshot = JSON.stringify(memoryDb || readLocalDb(), null, 2);
        try {
          await uploadToSupabase(snapshot);
          failures = 0;
        } catch (err) {
          failures += 1;
          console.error(`[Store] Supabase upload error (try ${failures}):`, err.message);
          if (failures < 6) {
            // Retry rather than drop: until it lands, a restart would lose these changes
            needsSync = true;
            await sleep(Math.min(30000, 1000 * 2 ** failures));
          }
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

  await ensureBucket();
  let lastError = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET_NAME).download(STATE_KEY);
    if (!error && data) {
      const text = await data.text();
      const parsed = hydrateDefaults(JSON.parse(text));
      memoryDb = parsed;
      writeLocalDb(parsed);
      // Keep the copy we started from, so a bad deploy can be rolled back
      supabaseAdmin.storage
        .from(BUCKET_NAME)
        .upload('db.backup.json', Buffer.from(text, 'utf-8'), { contentType: 'application/json', upsert: true })
        .catch(() => {});
      console.log(`[Store] Hydrated ${parsed.customers.length} stores from Supabase cloud storage.`);
      return memoryDb;
    }
    if (isNotFound(error)) {
      // Truly the first start: there is nothing in the cloud yet
      await uploadToSupabase(JSON.stringify(localBaseline, null, 2));
      console.log('[Store] Seeded Supabase cloud storage with initial db.json.');
      return memoryDb;
    }
    lastError = error;
    console.warn(`[Store] Could not load data from Supabase (try ${attempt}):`, error?.message);
    await sleep(2000 * attempt);
  }
  // Starting with an empty database here would overwrite every store in the cloud on the next save
  throw new Error(`Could not load data from Supabase, refusing to start: ${lastError?.message || 'unknown error'}`);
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
