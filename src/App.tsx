import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { TempAuthProvider } from "@/lib/tempAuth";
import { MaintenanceGate } from "@/components/MaintenanceGate";

import Index from "./pages/Index";
import { useAppBadgeWatcher } from "@/hooks/useAppBadgeWatcher";
import { InstallPrompt } from "@/components/InstallPrompt";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ScrollRestoration } from "@/components/ScrollRestoration";
import { PageSkeleton } from "@/components/Skeletons";

// Route-level code-splitting. Only the landing page (Index) is loaded eagerly
// so the first paint stays fast on low-bandwidth networks. Every other route
// downloads its JS chunk lazily on demand — a school laptop on ~50 kbps only
// pays for the pages a visitor actually opens.
const Student = lazy(() => import("./pages/Student"));
const Auth = lazy(() => import("./pages/Auth"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const PendingApproval = lazy(() => import("./pages/PendingApproval"));
const TempServiceUpdate = lazy(() => import("./pages/TempServiceUpdate"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const Upload = lazy(() => import("./pages/admin/Upload"));
const Arrangements = lazy(() => import("./pages/admin/Arrangements"));
const Admins = lazy(() => import("./pages/admin/Admins"));
const Profile = lazy(() => import("./pages/admin/Profile"));
const ArrangoGen = lazy(() => import("./pages/admin/ArrangoGen"));
const ArrangementDraft = lazy(() => import("./pages/admin/ArrangementDraft"));
const Timetable = lazy(() => import("./pages/admin/Timetable"));
const Teachers = lazy(() => import("./pages/admin/Teachers"));
const Tutorial = lazy(() => import("./pages/admin/Tutorial"));
const TutorialUpload = lazy(() => import("./pages/admin/TutorialUpload"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Stale-while-revalidate: paint cached data immediately, refresh in
      // background. On flaky school Wi-Fi this eliminates the "blank while
      // fetching" flicker between admin pages.
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      // Smart retry with exponential backoff, capped at 8s. School internet
      // often hiccups for 2–5s; we recover instead of failing the teacher.
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      networkMode: "offlineFirst",
    },
    mutations: {
      retry: 1,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
      networkMode: "offlineFirst",
    },
  },
});

const AppShell = ({ children }: { children: React.ReactNode }) => {
  useAppBadgeWatcher();
  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      
      <BrowserRouter>
        <AuthProvider>
          <TempAuthProvider>
            <Toaster />
          <Sonner duration={500} />
          <OfflineBanner />
          <MaintenanceGate>
            <AppShell>
              <ScrollRestoration />
              <Suspense fallback={<div className="min-h-dvh bg-[#FDFCFB] flex items-center justify-center p-6 text-sm font-medium text-[#49454F]">Loading...</div>}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/student" element={<Student />} />
                  <Route path="/auth" element={<Navigate to="/service-update" replace />} />
                  <Route path="/forgot-password" element={<Navigate to="/service-update" replace />} />
                  <Route path="/reset-password" element={<Navigate to="/service-update" replace />} />
                  <Route path="/pending-approval" element={<Navigate to="/service-update" replace />} />
                  <Route path="/service-update" element={<TempServiceUpdate />} />
                  <Route path="/admin" element={<AdminDashboard />} />
                  <Route path="/admin/upload" element={<Upload />} />
                  <Route path="/admin/arrangements" element={<Arrangements />} />
                  <Route path="/admin/arrangements/:id/draft" element={<ArrangementDraft />} />
                  <Route path="/admin/profile" element={<Navigate to="/admin" replace />} />
                  <Route path="/admin/arrango-gen" element={<Navigate to="/admin" replace />} />
                  <Route path="/admin/timetable" element={<Navigate to="/admin" replace />} />
                  <Route path="/admin/teachers" element={<Navigate to="/admin" replace />} />
                  <Route path="/admin/admins" element={<Navigate to="/admin" replace />} />
                  <Route path="/admin/tutorial" element={<Navigate to="/admin" replace />} />
                  <Route path="/admin/tutorial/upload" element={<Navigate to="/admin" replace />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
              <InstallPrompt />
            </AppShell>
          </MaintenanceGate>
          </TempAuthProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

