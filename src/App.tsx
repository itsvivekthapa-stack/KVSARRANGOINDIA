import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { MaintenanceGate } from "@/components/MaintenanceGate";
import Index from "./pages/Index";
import Student from "./pages/Student";
import Auth from "./pages/Auth";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import PendingApproval from "./pages/PendingApproval";
import AdminDashboard from "./pages/admin/Dashboard";
import Upload from "./pages/admin/Upload";
import Arrangements from "./pages/admin/Arrangements";
import Admins from "./pages/admin/Admins";
import Profile from "./pages/admin/Profile";
import ArrangoGen from "./pages/admin/ArrangoGen";
import ArrangementDraft from "./pages/admin/ArrangementDraft";
import Timetable from "./pages/admin/Timetable";
import Teachers from "./pages/admin/Teachers";
import Tutorial from "./pages/admin/Tutorial";
import { useAppBadgeWatcher } from "@/hooks/useAppBadgeWatcher";
import TutorialUpload from "./pages/admin/TutorialUpload";
import NotFound from "./pages/NotFound";
import V2AdminDashboard from "./v2/pages/Dashboard";
import V2Ingestion from "./v2/pages/Ingestion";
import V2Review from "./v2/pages/Review";
import V2Arrangements from "./v2/pages/Arrangements";
import V2Publish from "./v2/pages/Publish";
import V2Notifications from "./v2/pages/Notifications";
import V2Exports from "./v2/pages/Exports";
import V2Administration from "./v2/pages/Administration";
import V2Operations from "./v2/pages/Operations";

const queryClient = new QueryClient();

const AppShell = ({ children }: { children: React.ReactNode }) => {
  useAppBadgeWatcher();
  return <>{children}</>;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <AuthProvider>
          <Toaster />
          <Sonner duration={500} />
          <MaintenanceGate>
            <AppShell>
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
              {/* Phase 6 · parallel v2 routes — do not touch v1 above */}
              <Route path="/v2/admin" element={<V2AdminDashboard />} />
              <Route path="/v2/admin/ingestion" element={<V2Ingestion />} />
              <Route path="/v2/admin/review" element={<V2Review />} />
              <Route path="/v2/admin/review/:batchId" element={<V2Review />} />
              <Route path="/v2/admin/arrangements" element={<V2Arrangements />} />
              <Route path="/v2/admin/arrangements/:runId" element={<V2Arrangements />} />
              <Route path="/v2/admin/publish" element={<V2Publish />} />
              <Route path="/v2/admin/notifications" element={<V2Notifications />} />
              <Route path="/v2/admin/exports" element={<V2Exports />} />
              <Route path="/v2/admin/administration" element={<V2Administration />} />
              <Route path="/v2/admin/operations" element={<V2Operations />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </AppShell>
          </MaintenanceGate>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
