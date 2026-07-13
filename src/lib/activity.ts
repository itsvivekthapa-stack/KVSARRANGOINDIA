import { supabase } from "@/integrations/supabase/client";

export async function logActivity(action: string, details?: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data: prof } = await supabase.from("profiles").select("name").eq("id", user.id).maybeSingle();
  await supabase.from("activity_logs").insert({
    action,
    details: details ?? null,
    user_id: user.id,
    user_name: prof?.name ?? user.email ?? "Administration",
  });
}
