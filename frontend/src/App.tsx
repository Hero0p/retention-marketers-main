import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { Loader2 } from "lucide-react";

import AuthLayout from "./layouts/AuthLayout";
import DashboardLayout from "./layouts/DashboardLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { useThemeStore } from "./store/themeStore";
import { useAuthStore } from "./store/authStore";

// Auth pages are small and needed first – load eagerly.
import Login from "./pages/Login";
import Register from "./pages/Register";

// Dashboard pages are split per route (charts are heavy).
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Contacts = lazy(() => import("./pages/Contacts"));
const Templates = lazy(() => import("./pages/Templates"));
const CampaignsList = lazy(() => import("./pages/CampaignsList"));
const CampaignDetail = lazy(() => import("./pages/CampaignDetail"));
const Replies = lazy(() => import("./pages/Replies"));
const WhatsAppSettings = lazy(() => import("./pages/WhatsAppSettings"));
const DemoAnalytics = lazy(() => import("./pages/DemoAnalytics"));

// Email channel (src/features/email – see README.md there)
const EmailCampaignsPage = lazy(() => import("./features/email/EmailCampaignsPage"));
const EmailCampaignDetailPage = lazy(() => import("./features/email/EmailCampaignDetailPage"));
const EmailTemplatesPage = lazy(() => import("./features/email/EmailTemplatesPage"));
const EmailTemplateEditorPage = lazy(() => import("./features/email/EmailTemplateEditorPage"));
const EmailSettingsPage = lazy(() => import("./features/email/EmailSettingsPage"));

function GuestOnly({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return isAuthenticated ? <Navigate to="/" replace /> : <>{children}</>;
}

function PageFallback() {
  return (
    <div className="flex h-64 items-center justify-center text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  );
}

const page = (el: ReactNode) => <Suspense fallback={<PageFallback />}>{el}</Suspense>;

export default function App() {
  const isDark = useThemeStore((s) => s.isDark);
  return (
    <BrowserRouter>
      <Toaster richColors closeButton position="top-right" theme={isDark ? "dark" : "light"} />
      <Routes>
        {/* Public Auth Routes */}
        <Route element={<GuestOnly><AuthLayout /></GuestOnly>}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        {/* Sample report: mock data only, so it also opens without signing in */}
        <Route element={<DashboardLayout />}>
          <Route path="/sample-report" element={page(<DemoAnalytics />)} />
        </Route>

        {/* Protected Dashboard Routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/" element={page(<Dashboard />)} />
            <Route path="/contacts" element={page(<Contacts />)} />
            <Route path="/templates" element={page(<Templates />)} />
            <Route path="/campaigns" element={page(<CampaignsList />)} />
            <Route path="/campaigns/:id" element={page(<CampaignDetail />)} />
            <Route path="/replies" element={page(<Replies />)} />
            <Route path="/settings" element={page(<WhatsAppSettings />)} />
            <Route path="/email/campaigns" element={page(<EmailCampaignsPage />)} />
            <Route path="/email/campaigns/:id" element={page(<EmailCampaignDetailPage />)} />
            <Route path="/email/templates" element={page(<EmailTemplatesPage />)} />
            <Route path="/email/templates/new" element={page(<EmailTemplateEditorPage />)} />
            <Route path="/email/templates/:id" element={page(<EmailTemplateEditorPage />)} />
            <Route path="/email/settings" element={page(<EmailSettingsPage />)} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
