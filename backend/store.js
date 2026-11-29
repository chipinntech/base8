import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const DEFAULT_DB = {
  customers: [],
  groups: [],
  users: [],
  clickEvents: [],
};

function hydrateDefaults(db) {
  if (!db || typeof db !== 'object') return structuredClone(DEFAULT_DB);
  if (!Array.isArray(db.customers)) db.customers = [];
  if (!Array.isArray(db.groups)) db.groups = [];
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.clickEvents)) db.clickEvents = [];
  return db;
}

export function readDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2), 'utf-8');
    return structuredClone(DEFAULT_DB);
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    const hydrated = hydrateDefaults(parsed);
    return hydrated;
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

export function writeDb(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
}
