import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Clock, Mail, ShieldCheck, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { CreditLine } from "@/components/CreditLine";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

export default function PendingApproval() {
  const navigate = useNavigate();
  const { user, loading, isAdmin, isPending, profile, signOut } = useAuth();
  useDocumentTitle("Approval pending");

  useEffect(() => {
    if (loading) return;
    if (!user) navigate("/auth", { replace: true });
    else if (isAdmin) navigate("/admin", { replace: true });
  }, [loading, user, isAdmin, navigate]);

  if (loading || !user || isAdmin) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-white text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const email = profile?.email ?? user.email ?? "";
  const name = profile?.name ?? email.split("@")[0];

  return (
    <div className="min-h-dvh flex flex-col bg-[#f5f7f5]">
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-3xl bg-white border border-black/5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.25)] p-8 sm:p-10">
          <div className="flex items-center justify-center h-16 w-16 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto mb-6">
            <Clock className="h-8 w-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-center text-neutral-900">
            You're in the approval queue
          </h1>
          <p className="mt-3 text-center text-neutral-600 leading-relaxed">
            Hi <strong>{name}</strong>, your <strong>KVS ARRANGO</strong> account was
            created successfully. A super admin needs to approve access before you
            can sign in to the admin workspace.
          </p>

          <div className="mt-6 rounded-2xl bg-[#f5f7f5] border border-black/5 p-4 space-y-3 text-sm">
            <div className="flex items-center gap-3 text-neutral-700">
              <Mail className="h-4 w-4 text-emerald-600" />
              <span className="truncate">{email}</span>
            </div>
            <div className="flex items-center gap-3 text-neutral-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Status: <strong className="text-emerald-700">Pending approval</strong></span>
            </div>
          </div>

          <p className="mt-6 text-xs text-neutral-500 text-center leading-relaxed">
            You'll get access as soon as an administrator approves your request.
            You can safely close this tab — no further action is needed from you.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Button
              variant="outline"
              className="flex-1 rounded-full"
              onClick={async () => { await signOut(); navigate("/auth", { replace: true }); }}
            >
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
            <Button
              className="flex-1 rounded-full bg-emerald-600 hover:bg-emerald-700"
              onClick={() => window.location.reload()}
            >
              Check status again
            </Button>
          </div>
        </div>
      </main>
      <footer className="py-6">
        <CreditLine variant="admin" />
      </footer>
    </div>
  );
}
