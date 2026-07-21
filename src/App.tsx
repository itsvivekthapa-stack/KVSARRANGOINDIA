import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { MaintenanceGate } from "@/components/MaintenanceGate";
import Index from "./pages/Index";
import { useAppBadgeWatcher } from "@/hooks/useAppBadgeWatcher";
import { InstallPrompt } from "@/components/InstallPrompt";

// Route-level code-splitting. Only the landing page (Index) is loaded eagerly
// so the first paint stays fast on low-bandwidth networks. Every other route
// downloads its JS chunk lazily on demand — a school laptop on ~50 kbps only
// pays for the pages a visitor actually opens.
const Student = lazy(() => import("./pages/Student"));
const Auth = lazy(() => import("./pages/Auth"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const PendingApproval = lazy(() => import("./pages/PendingApproval"));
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
      // Cut network chatter on flaky school Wi-Fi: keep fetched data fresh
      // for 30s and reuse cached data for 5 min before garbage-collecting.
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const AppShell = ({ children }: { children: React.ReactNode }) => {
  useAppBadgeWatcher();
  return <>{children}</>;
};

// Minimal, style-free fallback — no layout shift, no extra CSS to download.
const RouteFallback = () => (
  <div
    aria-hidden="true"
    style={{ minHeight: "100vh", background: "hsl(var(--background))" }}
  />
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <AuthProvider>
          <Toaster />
          <Sonner duration={500} />
          <MaintenanceGate>
            <AppShell>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/student" element={<Student />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/pending-approval" element={<PendingApproval />} />
                  <Route path="/admin" element={<AdminDashboard />} />
                  <Route path="/admin/upload" element={<Upload />} />
                  <Route path="/admin/arrangements" element={<Arrangements />} />
                  <Route path="/admin/arrangements/:id/draft" element={<ArrangementDraft />} />
                  <Route path="/admin/admins" element={<Admins />} />
                  <Route path="/admin/profile" element={<Profile />} />
                  <Route path="/admin/arrango-gen" element={<ArrangoGen />} />
                  <Route path="/admin/timetable" element={<Timetable />} />
                  <Route path="/admin/teachers" element={<Teachers />} />
                  <Route path="/admin/tutorial" element={<Tutorial />} />
                  <Route path="/admin/tutorial/upload" element={<TutorialUpload />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
              <InstallPrompt />
            </AppShell>
          </MaintenanceGate>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
