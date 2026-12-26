import { createClient } from '@supabase/supabase-js';

// These are public client credentials by design. Row Level Security protects all data.
// Never place a service_role key in browser code.
const SUPABASE_URL = 'https://slldytfrvggutflvrsbh.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_zKEoXeOWeNDjRuqSnP8IUw_PwoLLo_A';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
