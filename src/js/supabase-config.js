import { mockSupabase } from './mock-supabase.js';

// Supabase configuration and client bootstrap
// Running in MOCK mode for frontend-only portfolio demonstration

const supabase = mockSupabase;

// Expose to window so ApiService and other modules can detect/use it
if (typeof window !== 'undefined') {
  window.supabaseClient = supabase;
}

export { supabase };

