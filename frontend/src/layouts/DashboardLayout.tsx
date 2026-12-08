import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  FileText,
  Send,
  MessagesSquare,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Monitor,
  ChevronsUpDown,
  ChartNoAxesCombined,
  LogIn,
  Mail,
  CirclePlay,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useAuthStore } from "../store/authStore";
import OnboardingGuide from "../features/onboarding/OnboardingGuide";
import { openGuide } from "../features/onboarding/guideStore";
import { useThemeStore, type Theme } from "../store/themeStore";
import { useWhatsAppStore } from "../store/whatsappStore";
import { authApi } from "../api/auth";
import Logo from "../components/Logo";
import { Button } from "../components/ui/button";
import { Avatar } from "../components/ui/feedback";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const NAV = [
  {
    section: "Overview",
    items: [
      { icon: LayoutDashboard, label: "Dashboard", path: "/" },
      { icon: Users, label: "Contacts", path: "/contacts" },
    ],
  },
  {
    // Email channel – src/features/email
    section: "Email",
    items: [
      { icon: Mail, label: "Email campaigns", path: "/email/campaigns" },
      { icon: Sparkles, label: "Email templates (AI)", path: "/email/templates" },
      { icon: SlidersHorizontal, label: "Email settings", path: "/email/settings" },
    ],
  },
  {
    section: "WhatsApp",
    items: [
      { icon: Send, label: "Campaigns", path: "/campaigns" },
      { icon: FileText, label: "Templates", path: "/templates" },
      { icon: MessagesSquare, label: "Replies", path: "/replies" },
    ],
  },
  {
    section: "Workspace",
    items: [{ icon: Settings, label: "Settings", path: "/settings" }],
  },
];

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

function ConnectionPill() {
  const status = useWhatsAppStore((s) => s.status);
  if (!status) return null;
  const state = !status.connected ? "missing" : status.verified === false ? "rejected" : "ok";
  const cfg = {
    ok: { label: status.verified ? "WhatsApp connected" : "WhatsApp configured", cls: "text-foreground", dot: "bg-success" },
    rejected: { label: "WhatsApp credentials rejected", cls: "border-destructive/40 text-destructive", dot: "bg-destructive" },
    missing: { label: "WhatsApp not connected", cls: "border-warning/40 text-warning", dot: "bg-warning" },
  }[state];
  return (
    <Link
      to="/settings"
      className={cn(
        "hidden items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors hover:bg-accent sm:inline-flex",
        cfg.cls
      )}
      title={status.error ?? `Using ${status.source === "env" ? "server default" : "workspace"} WhatsApp credentials`}
    >
      <span className={cn("h-2 w-2 rounded-full", cfg.dot)} />
      {cfg.label}
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {NAV.map((group) => (
        <div key={group.section}>
          <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
            {group.section}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  end={item.path === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                    )
                  }
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { logout, user, setUser, isAuthenticated } = useAuthStore();
  const { theme, setTheme } = useThemeStore();
  const refreshWhatsApp = useWhatsAppStore((s) => s.refresh);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Signed-out visitors can open the sample report; don't call the API for them.
    if (!isAuthenticated) return;
    // Verify once per session so a rejected token is visible everywhere.
    refreshWhatsApp(true);
    // Refresh the profile (older sessions stored a different user shape).
    authApi.me().then(setUser).catch(() => undefined);
  }, [isAuthenticated, refreshWhatsApp, setUser]);

  // Close the mobile drawer whenever the route changes (adjusting state during
  // render instead of in an effect avoids an extra render pass).
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setMobileOpen(false);
  }

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const ThemeIcon = THEMES.find((t) => t.value === theme)?.icon ?? Monitor;
  const companyName = user?.company_name || "My workspace";

  const sampleLink = (
    <NavLink
      to="/sample-report"
      className={({ isActive }) =>
        cn(
          "mb-2 flex items-center gap-3 rounded-lg border border-dashed px-3 py-2 text-sm font-medium transition-colors",
          isActive ? "border-primary/40 bg-primary/10 text-primary" : "text-muted-foreground hover:border-primary/40 hover:bg-sidebar-accent hover:text-foreground"
        )
      }
    >
      <ChartNoAxesCombined className="h-4 w-4 shrink-0" />
      <span className="flex-1">Sample report</span>
      <span className="rounded bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warning">Demo</span>
    </NavLink>
  );

  const accountMenu = !isAuthenticated ? (
    <Button className="w-full" onClick={() => navigate("/login")}>
      <LogIn /> Sign in
    </Button>
  ) : (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-sidebar-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Avatar name={companyName} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{companyName}</span>
            <span className="block truncate text-xs text-muted-foreground">{user?.email}</span>
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel>
          Signed in as <span className="font-medium text-foreground">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/settings")}>
          <Settings /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={openGuide}>
          <CirclePlay /> Watch the guide
        </DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={handleLogout}>
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="min-h-screen bg-background">
      {isAuthenticated && <OnboardingGuide />}
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-14 items-center border-b px-5">
          <Logo />
        </div>
        <Sidebar />
        <div className="border-t p-3">
          {sampleLink}
          {accountMenu}
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50 animate-fade-in" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col border-r bg-sidebar shadow-xl animate-slide-in">
            <div className="flex h-14 items-center justify-between border-b px-4">
              <Logo />
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X />
              </Button>
            </div>
            <Sidebar onNavigate={() => setMobileOpen(false)} />
            <div className="border-t p-3">
              {sampleLink}
              {accountMenu}
            </div>
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <Logo className="lg:hidden" collapsed />
          <div className="flex-1" />
          {isAuthenticated && (
            <Button variant="ghost" size="sm" onClick={openGuide} title="Watch the getting-started guide">
              <CirclePlay /> <span className="hidden sm:inline">Guide</span>
            </Button>
          )}
          <ConnectionPill />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Change theme">
                <ThemeIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-36">
              {THEMES.map((t) => (
                <DropdownMenuItem key={t.value} onSelect={() => setTheme(t.value)}>
                  <t.icon /> {t.label}
                  {theme === t.value && <span className="ml-auto text-xs text-primary">●</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
