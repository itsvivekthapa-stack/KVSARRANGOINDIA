import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.25.76";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const requestSchema = z.object({ email: z.string().trim().email().max(255) });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) return json({ error: "Enter a valid email address." }, 400);

    const url = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceRoleKey) return json({ error: "Recovery service unavailable." }, 500);

    const admin = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: profile, error } = await admin
      .from("profiles")
      .select("id,name,email,avatar_url")
      .ilike("email", parsed.data.email)
      .maybeSingle();

    if (error) throw error;
    if (!profile) return json({ profile: null });

    let avatarUrl: string | null = null;
    if (profile.avatar_url) {
      const { data: signed } = await admin.storage
        .from("profile-media")
        .createSignedUrl(profile.avatar_url, 10 * 60);
      avatarUrl = signed?.signedUrl ?? null;
    }

    return json({ profile: { ...profile, avatar_url: avatarUrl } });
  } catch (error) {
    console.error("recovery-profile failed", error instanceof Error ? error.message : error);
    return json({ error: "Could not look up that account right now." }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}