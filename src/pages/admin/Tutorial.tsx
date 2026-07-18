import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, Loader2, UploadCloud } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import PremiumVideoPlayer from "@/components/PremiumVideoPlayer";
import tutorialPosterAsset from "@/assets/tutorial-poster.png.asset.json";
const tutorialPoster = tutorialPosterAsset.url;

export default function Tutorial() {
  useDocumentTitle("Tutorial");
  const { isAdmin, isSuperAdmin, loading } = useAuth();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [noVideo, setNoVideo] = useState(false);
  const [loadingUrl, setLoadingUrl] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "admin_tutorial").maybeSingle();
      const path = (data?.value as any)?.path;
      if (!path) { setNoVideo(true); setLoadingUrl(false); return; }
      const { data: signed, error } = await supabase.storage.from("tutorials").createSignedUrl(path, 60 * 60 * 6);
      if (error || !signed) { setNoVideo(true); setLoadingUrl(false); return; }
      setSignedUrl(signed.signedUrl);
      setLoadingUrl(false);
    })();
  }, []);

  if (loading) return null;
  if (!isAdmin) return <Navigate to="/admin" replace />;

  return (
    <AdminLayout fullWidth>
      <div className="upload-page relative -mx-4 -mt-4 min-h-full px-3 pb-10 pt-3 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-8">
        <div className="mx-auto w-full max-w-[1180px] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <Button asChild variant="ghost" size="sm" className="text-[hsl(var(--upload-ink))] hover:bg-[hsl(var(--upload-soft))]">
              <Link to="/admin"><ArrowLeft className="h-4 w-4 mr-1.5" />Dashboard</Link>
            </Button>
          </div>

          <header>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[hsl(var(--upload-ink))]">Administration walkthrough</h1>
          </header>

          {loadingUrl && (
            <div className="aspect-video w-full rounded-[22px] bg-gradient-to-br from-[#1a1740] via-[#2b2260] to-[#5a4bb6] flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-white/80" />
            </div>
          )}

          {noVideo && !loadingUrl && (
            <div className="aspect-video w-full rounded-[22px] overflow-hidden bg-gradient-to-br from-slate-900 to-slate-700 text-white flex flex-col items-center justify-center px-6 text-center">
              <p className="font-serif text-xl font-semibold">No tutorial uploaded yet</p>
              <p className="text-sm text-white/70 mt-1 mb-4">The Primary Administrator can upload one to make it live here.</p>
              {isSuperAdmin && (
                <Button asChild variant="secondary"><Link to="/admin/tutorial/upload"><UploadCloud className="h-4 w-4 mr-1.5" />Upload now</Link></Button>
              )}
            </div>
          )}

          {signedUrl && (
            <PremiumVideoPlayer src={signedUrl} poster={tutorialPoster} title="Administration walkthrough" />
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
