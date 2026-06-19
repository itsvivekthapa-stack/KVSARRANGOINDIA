import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth";
import Index from "./pages/Index";
import Student from "./pages/Student";
import Auth from "./pages/Auth";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import AdminDashboard from "./pages/admin/Dashboard";
import Upload from "./pages/admin/Upload";
import Arrangements from "./pages/admin/Arrangements";
import Admins from "./pages/admin/Admins";
import Profile from "./pages/admin/Profile";
import ArrangoGen from "./pages/admin/ArrangoGen";
import Timetable from "./pages/admin/Timetable";
import Teachers from "./pages/admin/Teachers";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/student" element={<Student />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/upload" element={<Upload />} />
            <Route path="/admin/arrangements" element={<Arrangements />} />
            <Route path="/admin/admins" element={<Admins />} />
            <Route path="/admin/profile" element={<Profile />} />
            <Route path="/admin/arrango-gen" element={<ArrangoGen />} />
            {/* Beta features — disabled in v1.0.4, redirect to dashboard */}
            <Route path="/admin/timetable" element={<Navigate to="/admin" replace />} />
            <Route path="/admin/teachers" element={<Navigate to="/admin" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
