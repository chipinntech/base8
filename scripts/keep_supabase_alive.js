/**
 * Base8 - Supabase Heartbeat & Keep-Alive Script
 * 
 * Prevents Supabase Free Tier projects from pausing after 7 days of inactivity.
 * Pings the database with a lightweight query and logs timestamp.
 * 
 * Run manually:
 *   node --env-file=.env scripts/keep_supabase_alive.js
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('[Keep-Alive Error] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function pingSupabase() {
  const timestamp = new Date().toISOString();
  console.log(`[Base8 Heartbeat] Pinging Supabase at ${timestamp}...`);

  try {
    const { data, error } = await supabase
      .from('merchants')
      .select('id')
      .limit(1);

    if (error) {
      // Fallback query to auth or storage if table is empty
      const { data: bucketData, error: bucketErr } = await supabase.storage.listBuckets();
      if (bucketErr) {
        throw new Error(error.message || bucketErr.message);
      }
      console.log(`[Base8 Heartbeat] ✅ Supabase Storage is alive! (${bucketData?.length || 0} buckets)`);
      return { ok: true, timestamp, source: 'storage' };
    }

    console.log(`[Base8 Heartbeat] ✅ Supabase PostgreSQL is active! (Record count sample: ${data?.length})`);
    return { ok: true, timestamp, source: 'merchants' };
  } catch (err) {
    console.error(`[Base8 Heartbeat] ❌ Failed to ping Supabase:`, err.message);
    return { ok: false, timestamp, error: err.message };
  }
}

pingSupabase().then((res) => {
  if (!res.ok) process.exit(1);
});
