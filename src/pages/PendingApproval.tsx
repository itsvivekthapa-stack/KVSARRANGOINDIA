import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Clock, Mail, ShieldCheck, LogOut, XCircle, Send, MessageSquare } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CreditLine } from "@/components/CreditLine";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const MAX_NOTE = 500;

export default function PendingApproval() {
  const navigate = useNavigate();
  const { user, loading, isAdmin, profile, signOut, refreshRole } = useAuth();
  useDocumentTitle("Approval pending");

  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (loading) return;
    if (!user) navigate("/auth", { replace: true });
    else if (isAdmin) navigate("/admin", { replace: true });
  }, [loading, user, isAdmin, navigate]);

  useEffect(() => {
    setNote(profile?.access_note ?? "");
  }, [profile?.access_note]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (loading || !user || isAdmin) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-white text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const email = profile?.email ?? user.email ?? "";
  const name = profile?.name ?? email.split("@")[0];
  const status = profile?.access_status ?? "pending";
  const isRejected = status === "rejected";
  const lastRequestedAt = profile?.access_requested_at ? new Date(profile.access_requested_at).getTime() : 0;
  const lastReviewedAt = profile?.access_reviewed_at ? new Date(profile.access_reviewed_at).getTime() : 0;
  const cooldownStartedAt = Math.max(lastRequestedAt, lastReviewedAt);
  const cooldownSeconds = Math.max(0, Math.ceil((cooldownStartedAt + 2 * 60 * 1000 - now) / 1000));
  const cooldownLabel = cooldownSeconds > 0
    ? `${Math.floor(cooldownSeconds / 60)}:${String(cooldownSeconds % 60).padStart(2, "0")}`
    : null;

  const submitRequest = async () => {
    setSubmitting(true);
    try {
      const { error } = await (supabase as any).rpc("request_admin_access", { _note: note.trim() });
      if (error) throw error;
      await refreshRole();
      setNow(Date.now());
      toast({ title: "Request sent", description: "Your access request has been re-submitted." });
    } catch (e: any) {
      toast({ title: "Couldn't send request", description: e?.message ?? "Please try again.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#f5f7f5]">
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl bg-white border border-black/5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.25)] p-6 sm:p-8">
          <div className={`flex items-center justify-center h-14 w-14 rounded-2xl mx-auto mb-5 ${
            isRejected ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"
          }`}>
            {isRejected ? <XCircle className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
          </div>

          <h1 className="text-xl sm:text-[22px] font-semibold text-center text-neutral-900 leading-snug tracking-tight">
            {isRejected ? "Your request was declined" : "You're in the approval queue"}
          </h1>

          <p className="mt-3 text-center text-[13.5px] sm:text-sm text-neutral-600 leading-relaxed">
            {isRejected ? (
              <>Hi <strong className="text-neutral-800">{name}</strong>, the <strong className="text-neutral-800">Primary Administrator</strong> reviewed your request and didn't approve it this time. You can send a fresh request with more context below.</>
            ) : (
              <>Hi <strong className="text-neutral-800">{name}</strong>, your account was created successfully. The <strong className="text-neutral-800">Primary Administrator</strong> will review your request shortly.</>
            )}
          </p>

          <div className="mt-5 rounded-2xl bg-[#f7f9f7] border border-black/5 p-3.5 space-y-2.5 text-[13px]">
            <div className="flex items-center gap-2.5 text-neutral-700">
              <Mail className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="truncate">{email}</span>
            </div>
            <div className="flex items-center gap-2.5 text-neutral-700">
              <ShieldCheck className={`h-4 w-4 shrink-0 ${isRejected ? "text-red-600" : "text-emerald-600"}`} />
              <span>
                Status:{" "}
                <strong className={isRejected ? "text-red-700" : "text-emerald-700"}>
                  {isRejected ? "Rejected" : "Pending approval"}
                </strong>
              </span>
            </div>
          </div>

          {isRejected && profile?.rejection_reason ? (
            <div className="mt-4 rounded-2xl border border-red-100 bg-red-50/60 p-3.5 text-[13px]">
              <div className="flex items-start gap-2.5 text-red-800">
                <MessageSquare className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium">Reason from Primary Administrator</div>
                  <p className="mt-1 text-red-700/90 leading-relaxed whitespace-pre-wrap">{profile.rejection_reason}</p>
                </div>
              </div>
            </div>
          ) : null}

          <div className="mt-5">
            <label htmlFor="access-note" className="text-[12.5px] font-medium text-neutral-700">
              {isRejected ? "Update your introduction" : "Introduce yourself (optional)"}
            </label>
            <p className="text-[11.5px] text-neutral-500 mt-0.5">
              Share who you are, your role at the school, or why you need access. The Primary Administrator will see this.
            </p>
            <Textarea
              id="access-note"
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, MAX_NOTE))}
              placeholder="e.g. I'm Priya Sharma, Vice Principal. Please grant me access to manage arrangements for Grade 9–12."
              rows={4}
              className="mt-2 rounded-2xl text-[13px] resize-none"
            />
            <div className="mt-1 flex justify-end text-[11px] text-neutral-400">
              {note.length}/{MAX_NOTE}
            </div>
          </div>

          <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
            <Button
              variant="outline"
              className="flex-1 rounded-full h-11 text-sm"
              onClick={async () => { await signOut(); navigate("/auth", { replace: true }); }}
            >
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
            <Button
              className="flex-1 rounded-full h-11 text-sm bg-emerald-600 hover:bg-emerald-700"
              onClick={submitRequest}
              disabled={submitting || cooldownSeconds > 0}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  {cooldownLabel ? `Try again in ${cooldownLabel}` : isRejected ? "Send new request" : (profile?.access_note ? "Update request" : "Send request")}
                </>
              )}
            </Button>
          </div>

          {!isRejected ? (
            <button
              onClick={() => refreshRole()}
              className="mt-4 w-full text-[12px] text-neutral-500 hover:text-neutral-800 transition"
            >
              Check status again
            </button>
          ) : null}
        </div>
      </main>
      <footer className="py-6">
        <CreditLine variant="admin" />
      </footer>
    </div>
  );
}
