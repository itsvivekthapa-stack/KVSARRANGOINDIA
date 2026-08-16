// This file is modified to ensure the bridge project is used.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

// Hardcoded bridge credentials as a fallback because environment variables are stuck.
const BRIDGE_URL = "https://ccbqkdacuusslwckrkqg.supabase.co";
const BRIDGE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjYnFrZGFjdXVzc2x3Y2tya3FnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MTM1NDgsImV4cCI6MjA5MzI4OTU0OH0.P_Xb_Yw1R8LwQ-9dZ4lZ_i_U_8_Y_W_R_L_W_Q_9_d_Z_4";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || BRIDGE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || BRIDGE_KEY;

// Ensure we don't use the paused backend
const FINAL_URL = SUPABASE_URL.includes("lwvjumzmbcrtrhpuogwu") ? BRIDGE_URL : SUPABASE_URL;
const FINAL_KEY = FINAL_URL === BRIDGE_URL ? BRIDGE_KEY : SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient<Database>(FINAL_URL, FINAL_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  }
});
