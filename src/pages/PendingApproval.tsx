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
        <div className="w-full max-w-md rounded-3xl bg-white border border-black/5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.25)] p-6 sm:p-8">
          <div className="flex items-center justify-center h-14 w-14 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto mb-5">
            <Clock className="h-7 w-7" />
          </div>
          <h1 className="text-xl sm:text-[22px] font-semibold text-center text-neutral-900 leading-snug tracking-tight">
            You're in the approval queue
          </h1>
          <p className="mt-3 text-center text-[13.5px] sm:text-sm text-neutral-600 leading-relaxed">
            Hi <strong className="text-neutral-800">{name}</strong>, your account
            was created successfully. The <strong className="text-neutral-800">Primary Administrator</strong> will
            review your request shortly.
          </p>

          <div className="mt-5 rounded-2xl bg-[#f7f9f7] border border-black/5 p-3.5 space-y-2.5 text-[13px]">
            <div className="flex items-center gap-2.5 text-neutral-700">
              <Mail className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="truncate">{email}</span>
            </div>
            <div className="flex items-center gap-2.5 text-neutral-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Status: <strong className="text-emerald-700">Pending approval</strong></span>
            </div>
          </div>

          <p className="mt-5 text-[12px] text-neutral-500 text-center leading-relaxed">
            You'll be notified once access is granted. Feel free to close this tab.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
            <Button
              variant="outline"
              className="flex-1 rounded-full h-11 text-sm"
              onClick={async () => { await signOut(); navigate("/auth", { replace: true }); }}
            >
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
            <Button
              className="flex-1 rounded-full h-11 text-sm bg-emerald-600 hover:bg-emerald-700"
              onClick={() => window.location.reload()}
            >
              Check status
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
