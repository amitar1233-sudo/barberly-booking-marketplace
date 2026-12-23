import { createClient } from "@supabase/supabase-js";

// Values pasted into a hosting dashboard often pick up stray spaces, so trim them.
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

if (!url || !publishableKey) {
  throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then rebuild the app.");
}

/** The app's only Supabase client. Import this instead of calling createClient again. */
export const supabase = createClient(url, publishableKey);
