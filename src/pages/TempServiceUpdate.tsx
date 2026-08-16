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
        <div className="w-full max-w-[480px] animate-in fade-in slide-in-from-bottom-4 duration-500">
          
          {step === "ack" ? (
            <div className="m3-card p-6 sm:p-8 space-y-6">
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="w-16 h-16 bg-[#F7F2FA] rounded-full flex items-center justify-center text-[#6750A4]">
                  <ShieldCheck className="h-8 w-8" />
                </div>
                <div className="space-y-2">
                  <h1 className="text-3xl font-bold tracking-tight font-serif">Arrango Service Update</h1>
                  <p className="text-sm text-[#49454F] leading-relaxed">
                    Arrango is currently operating with a limited set of administration features while the Arrango Crew works on restoring the complete Arrango Cloud experience.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-[#49454F]/70">Available right now</h2>
                  <ul className="space-y-2 text-sm font-medium">
                    <li className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#6750A4]" />
                      Upload Arrangement
                    </li>
                    <li className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#6750A4]" />
                      Manage Arrangement
                    </li>
                  </ul>
                </div>

                <div className="p-4 bg-[#F7F2FA] rounded-2xl space-y-2">
                  <h3 className="text-sm font-bold text-[#1D192B]">Your accounts & data are safe</h3>
                  <p className="text-xs text-[#49454F] leading-relaxed">
                    Your existing Arrango accounts and school data remain securely preserved in Arrango Cloud. Once restored, all data will return to the normal experience.
                  </p>
                </div>

                <p className="text-xs text-[#49454F]/60 italic text-center">
                  Temporary access is being provided so teachers can continue using essential tools.
                </p>

                <Button 
                  onClick={() => setStep("key")}
                  className="w-full h-12 bg-[#1C1B1F] text-white hover:bg-[#1C1B1F]/90 rounded-full font-bold uppercase tracking-widest text-xs transition-all"
                >
                  I Understand & Continue <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="m3-card p-6 sm:p-8 space-y-6">
               <div className="flex flex-col items-center text-center space-y-4">
                <div className="w-16 h-16 bg-[#F7F2FA] rounded-full flex items-center justify-center text-[#6750A4]">
                  <ShieldAlert className="h-8 w-8" />
                </div>
                <div className="space-y-2">
                  <h1 className="text-3xl font-bold tracking-tight font-serif">Administration Access</h1>
                  <p className="text-sm text-[#49454F]">
                    Enter the temporary access key to continue.
                  </p>
                </div>
              </div>

              <form onSubmit={handleGrant} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="access-key" className="text-sm font-bold text-[#1D192B] ml-1">Access key</Label>
                  <Input 
                    id="access-key"
                    type="password"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="h-14 rounded-2xl border-2 border-[#1C1B1F] bg-white text-lg focus-visible:ring-0 focus-visible:border-[#6750A4]"
                    autoFocus
                  />
                </div>

                <Button 
                  type="submit"
                  disabled={busy || !key}
                  className="w-full h-12 bg-[#6750A4] text-white hover:bg-[#6750A4]/90 rounded-full font-bold uppercase tracking-widest text-xs transition-all shadow-lg shadow-[#6750A4]/20"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Continue
                </Button>
                
                <button 
                  type="button"
                  onClick={() => setStep("ack")}
                  className="w-full text-xs font-bold uppercase tracking-widest text-[#49454F] hover:text-[#1D192B] transition-colors"
                >
                  Back
                </button>
              </form>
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
