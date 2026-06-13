import { useState } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { 
  LayoutDashboard, 
  Users, 
  MessageSquare, 
  Send, 
  Reply, 
  Settings, 
  LogOut,
  Menu,
  MessageSquareText
} from "lucide-react";
import { Button } from "../components/ui/button";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/" },
  { icon: Users, label: "Contacts", path: "/contacts" },
  { icon: MessageSquare, label: "Templates", path: "/templates" },
  { icon: Send, label: "Campaigns", path: "/campaigns" },
  { icon: Reply, label: "Replies", path: "/replies" },
  { icon: Settings, label: "WhatsApp Settings", path: "/settings" },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { logout, user } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      {/* Mobile Header */}
      <div className="md:hidden flex items-center justify-between p-4 border-b bg-card text-card-foreground">
        <div className="flex items-center gap-2 font-bold">
          <MessageSquareText className="h-6 w-6 text-primary" />
          <span>RetentionMarketers</span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(!sidebarOpen)}>
          <Menu className="h-6 w-6" />
        </Button>
      </div>

      {/* Sidebar */}
      <aside className={`
        ${sidebarOpen ? "block" : "hidden"} 
        md:flex flex-col w-full md:w-64 border-r bg-card text-card-foreground p-4 shrink-0
      `}>
        <div className="hidden md:flex items-center gap-2 px-2 mb-8 text-xl font-bold">
          <MessageSquareText className="h-6 w-6 text-primary" />
          <span>RetentionMarketers</span>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `
                flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors
                ${isActive 
                  ? "bg-primary text-primary-foreground" 
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }
              `}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto pt-4 border-t">
          <div className="px-3 py-2 mb-2 text-sm text-muted-foreground truncate">
            {user?.name || user?.email}
          </div>
          <Button 
            variant="ghost" 
            className="w-full justify-start text-muted-foreground hover:text-destructive" 
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4 mr-3" />
            Logout
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-auto bg-background p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
