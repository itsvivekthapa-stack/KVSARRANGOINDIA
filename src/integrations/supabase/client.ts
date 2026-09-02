import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';

// Emergency bridge credentials - hardcoded to bypass environment variable caching issues
const BRIDGE_URL = "https://ccbqkdacuusslwckrkqg.supabase.co";
const BRIDGE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjYnFrZGFjdXVzc2x3Y2tya3FnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4Nzc2MjMsImV4cCI6MjEwMjQ1MzYyM30.DowufcnACilwNNLEPfAcz-z3qd_Fch5kc59zU1-HIR4";

export const supabase = createClient<Database>(BRIDGE_URL, BRIDGE_KEY, {
  auth: {
    storage: brokeredPreviewStorage(),
    persistSession: true,
    autoRefreshToken: true,
  }
});
