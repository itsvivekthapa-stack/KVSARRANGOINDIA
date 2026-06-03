import { useEffect, useState } from "react";
import { Loader2, Save, KeyRound } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { AdminLayout } from "@/components/AdminLayout";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

export default function Profile() {
  useDocumentTitle("Profile");
  const { user, profile, refreshRole, isSuperAdmin } = useAuth();
  const [name, setName] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [busy, setBusy] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);

  useEffect(() => { setName(profile?.name ?? ""); }, [profile]);

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = z.string().trim().min(1).max(100).safeParse(name);
    if (!parsed.success) return toast({ title: "Enter a valid name", variant: "destructive" });
    setBusy(true);
    try {
      const { error } = await supabase.from("profiles").update({ name: parsed.data }).eq("id", user!.id);
      if (error) throw error;
      await logActivity("Profile updated", `Name set to ${parsed.data}`);
      toast({ title: "Profile saved" });
      refreshRole();
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.length < 6) return toast({ title: "Password too short", variant: "destructive" });
    if (pwd !== pwd2) return toast({ title: "Passwords don't match", variant: "destructive" });
    setPwdBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pwd });
      if (error) throw error;
      await logActivity("Password changed");
      toast({ title: "Password updated" });
      setPwd(""); setPwd2("");
    } catch (err: any) {
      toast({ title: "Update failed", description: err.message, variant: "destructive" });
    } finally { setPwdBusy(false); }
  };

  return (
    <AdminLayout>
      <PageHeader subtitle="Account" title="Your profile" />

      <div className="grid lg:grid-cols-2 gap-6 max-w-4xl">
        <form onSubmit={saveName} className="institutional-card p-6 sm:p-7 space-y-4">
          <h3 className="font-serif text-lg font-semibold">Personal details</h3>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={user?.email ?? ""} disabled />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="name">Full name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Input value={isSuperAdmin ? "Super Administrator" : "Administrator"} disabled />
          </div>
          <Button type="submit" className="gap-2" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save changes
          </Button>
        </form>

        <form onSubmit={changePassword} className="institutional-card p-6 sm:p-7 space-y-4">
          <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" /> Change password
          </h3>
          <div className="space-y-1.5">
            <Label htmlFor="pwd">New password</Label>
            <Input id="pwd" type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pwd2">Confirm new password</Label>
            <Input id="pwd2" type="password" value={pwd2} onChange={(e) => setPwd2(e.target.value)} autoComplete="new-password" />
          </div>
          <Button type="submit" variant="outline" className="gap-2" disabled={pwdBusy}>
            {pwdBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Update password
          </Button>
        </form>
      </div>
    </AdminLayout>
  );
}
