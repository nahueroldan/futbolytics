import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";

let _supabase: ReturnType<typeof createClient<Database>> | null = null;

export function getSupabase() {
	if (_supabase) return _supabase;

	const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
	const supabaseAnonKey =
		process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
		process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

	if (!supabaseUrl || !supabaseAnonKey) {
		throw new Error(
			"Missing Supabase environment variables: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are required.",
		);
	}

	_supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);
	return _supabase;
}

// Backward compat: existing code uses `supabase.from(...)`
export const supabase = new Proxy(
	{} as ReturnType<typeof createClient<Database>>,
	{
		get(_target, prop) {
			const client = getSupabase();
			return Reflect.get(client, prop);
		},
	},
);
