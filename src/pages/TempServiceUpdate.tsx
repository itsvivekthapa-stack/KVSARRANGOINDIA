import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, ArrowRight, ShieldAlert, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTempAuth } from "@/lib/tempAuth";
import { toast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { CreditLine } from "@/components/CreditLine";
import { assetUrl } from "@/lib/assetUrl";
import adminIllustration from "@/assets/admin-illustration.png.asset.json";

export default function TempServiceUpdate() {
  useDocumentTitle("Service Update");
  const [step, setStep] = useState<"ack" | "key">("ack");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const { grantAccess } = useTempAuth();
  const navigate = useNavigate();

  const handleGrant = (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    // Artificial delay for Material 3 feel
    setTimeout(() => {
      const ok = grantAccess(key);
      if (ok) {
        toast({ title: "Access granted", description: "Redirecting to dashboard..." });
        navigate("/admin", { replace: true });
      } else {
        toast({ title: "Invalid key", description: "Please check your access key.", variant: "destructive" });
        setBusy(false);
      }
    }, 600);
  };

  return (
    <div className="min-h-dvh bg-[#FDFCFB] text-[#1C1B1F] selection:bg-[#E8DEF8] selection:text-[#1D192B] flex flex-col font-sans antialiased">
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-[560px] animate-in fade-in slide-in-from-bottom-4 duration-700 px-4 sm:px-0">
          
          {step === "ack" ? (
            <div className="m3-card overflow-hidden bg-white border-2 border-[#1C1B1F] shadow-[8px_8px_0px_0px_rgba(28,27,31,1)]">
              <div className="relative h-[160px] sm:h-[220px] bg-[#EADDFF] flex items-center justify-center p-8 border-b-2 border-[#1C1B1F]">
                <div className="relative group">
                  <div className="absolute -inset-4 bg-[#6750A4]/10 rounded-full blur-2xl group-hover:blur-3xl transition-all duration-500 opacity-0 group-hover:opacity-100" />
                  <div className="w-24 h-24 bg-white border-2 border-[#1C1B1F] rounded-3xl flex items-center justify-center text-[#6750A4] shadow-[4px_4px_0px_0px_rgba(28,27,31,1)] relative z-10 transform -rotate-3 transition-transform hover:rotate-0">
                    <ShieldCheck className="h-12 w-12" strokeWidth={1.5} />
                  </div>
                </div>
              </div>

              <div className="p-8 sm:p-10 space-y-8">
                <div className="space-y-4">
                  <h1 className="text-3xl sm:text-[40px] font-bold leading-[1.1] tracking-tight text-[#1C1B1F] font-serif">
                    Arrango Bridge.
                  </h1>
                  <p className="text-base sm:text-[17px] text-[#49454F] leading-relaxed font-medium">
                    Our cloud systems are undergoing maintenance. We've deployed a temporary bridge to keep school arrangements moving.
                  </p>
                </div>

                <div className="space-y-6">
                  <div className="grid gap-4">
                    <div className="flex items-start gap-4 p-4 rounded-2xl bg-[#F7F2FA] border border-[#E7E0EC]">
                      <div className="w-10 h-10 shrink-0 rounded-full bg-[#EADDFF] flex items-center justify-center text-[#6750A4] font-bold">1</div>
                      <div className="space-y-1">
                        <h3 className="font-bold text-[#1D192B]">Access Essential Tools</h3>
                        <p className="text-sm text-[#49454F]">Upload and Manage arrangements are active for all authorized staff.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-4 p-4 rounded-2xl bg-[#F7F2FA] border border-[#E7E0EC]">
                      <div className="w-10 h-10 shrink-0 rounded-full bg-[#EADDFF] flex items-center justify-center text-[#6750A4] font-bold">2</div>
                      <div className="space-y-1">
                        <h3 className="font-bold text-[#1D192B]">Data Security</h3>
                        <p className="text-sm text-[#49454F]">Your permanent accounts and historical data are safe behind Arrango's Bit-Lockers.</p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4">
                    <Button 
                      onClick={() => setStep("key")}
                      className="w-full h-16 bg-[#1C1B1F] text-white hover:bg-[#1C1B1F]/90 rounded-2xl font-bold uppercase tracking-widest text-sm transition-all shadow-[4px_4px_0px_0px_rgba(103,80,164,0.3)] active:translate-y-1 active:shadow-none"
                    >
                      Acknowledge & Continue <ArrowRight className="ml-3 h-5 w-5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="m3-card overflow-hidden bg-white border-2 border-[#1C1B1F] shadow-[8px_8px_0px_0px_rgba(28,27,31,1)]">
              <div className="p-8 sm:p-12 space-y-10">
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-[#F7F2FA] border-2 border-[#1C1B1F] rounded-2xl flex items-center justify-center text-[#6750A4] shadow-[4px_4px_0px_0px_rgba(28,27,31,1)]">
                    <ShieldAlert className="h-8 w-8" strokeWidth={1.5} />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-2xl sm:text-[32px] font-bold tracking-tight text-[#1C1B1F] font-serif">Security Gateway</h1>
                    <p className="text-base sm:text-lg text-[#49454F] font-medium leading-snug">
                      Enter the Arrango Crew bridge key to unlock administration.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleGrant} className="space-y-8">
                  <div className="space-y-3">
                    <Label htmlFor="access-key" className="text-sm font-black uppercase tracking-widest text-[#1D192B] ml-1">Bridge Key</Label>
                    <Input 
                      id="access-key"
                      type="password"
                      value={key}
                      onChange={(e) => setKey(e.target.value)}
                      placeholder="••••••••••••"
                      required
                      className="h-14 sm:h-16 rounded-2xl border-2 border-[#1C1B1F] bg-white text-lg sm:text-xl font-mono focus-visible:ring-4 focus-visible:ring-[#EADDFF] focus-visible:border-[#6750A4] transition-all"
                      autoFocus
                    />
                  </div>

                  <div className="space-y-4">
                    <Button 
                      type="submit"
                      disabled={busy || !key}
                      className="w-full h-16 bg-[#6750A4] text-white hover:bg-[#6750A4]/90 rounded-2xl font-bold uppercase tracking-widest text-sm transition-all shadow-[4px_4px_0px_0px_rgba(28,27,31,1)] active:translate-y-1 active:shadow-none"
                    >
                      {busy ? <Loader2 className="h-5 w-5 animate-spin mr-3" /> : null}
                      Unlock Access
                    </Button>
                    
                    <button 
                      type="button"
                      onClick={() => setStep("ack")}
                      className="w-full text-xs font-black uppercase tracking-[0.2em] text-[#49454F] hover:text-[#1D192B] transition-colors py-2"
                    >
                      ← Return to update
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="p-6 flex justify-center">
        <CreditLine variant="admin" />
      </footer>
    </div>
  );
}
