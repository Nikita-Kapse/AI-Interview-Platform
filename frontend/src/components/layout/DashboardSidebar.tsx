import { Link, useLocation, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  FileText,
  Video,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Shield,
  User,
  Briefcase,
  Layers,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { signOut } from 'firebase/auth';
import { auth } from '@/firebase';
import { toast } from 'sonner';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const applicantNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/applicant', icon: LayoutDashboard },
  { label: 'Job Board', href: '/jobs', icon: Briefcase },
  { label: 'Smart Job Match', href: '/smart-match', icon: Sparkles },
  { label: 'My Applications', href: '/my-applications', icon: FileText },
  { label: 'Mock Interview', href: '/mock-interview', icon: Video },
  { label: 'Profile', href: '/profile', icon: User },
];

const interviewerNavItems: NavItem[] = [
  { label: 'Dashboard', href: '/interviewer', icon: LayoutDashboard },
  { label: 'Post a Job', href: '/interviewer/post-job', icon: Briefcase },
  { label: 'My Jobs', href: '/interviewer/jobs', icon: Layers },
  { label: 'Profile', href: '/profile', icon: User },
];

interface DashboardSidebarProps {
  role: 'applicant' | 'interviewer';
}

export function DashboardSidebar({ role }: DashboardSidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useAuth();
  const navItems = role === 'applicant' ? applicantNavItems : interviewerNavItems;

  const handleLogout = async () => {
    try {
      await signOut(auth);
      localStorage.removeItem('userRole');
      localStorage.removeItem('userMongoId');
      localStorage.removeItem('interviewId');
      toast.success('Signed out successfully');
      navigate('/login');
    } catch (error: any) {
      toast.error(error.message || 'Failed to sign out');
    }
  };

  return (
    <aside
      className={cn(
        'flex flex-col bg-sidebar text-sidebar-foreground transition-all duration-300',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      {/* Logo */}
      <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
        {!collapsed && (
          <Link to="/" className="flex items-center gap-2">
            <Shield className="h-8 w-8 text-sidebar-primary" />
            <span className="text-lg font-semibold">SecureAI</span>
          </Link>
        )}
        {collapsed && (
          <Shield className="mx-auto h-8 w-8 text-sidebar-primary" />
        )}
      </div>

      {/* Toggle Button */}
      <Button
        variant="ghost"
        size="icon"
        className="absolute left-full top-4 z-10 -translate-x-1/2 rounded-full border bg-card text-foreground shadow-md hover:bg-secondary"
        onClick={() => setCollapsed(!collapsed)}
      >
        {collapsed ? (
          <ChevronRight className="h-4 w-4" />
        ) : (
          <ChevronLeft className="h-4 w-4" />
        )}
      </Button>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 p-3">
        {navItems.map((item) => {
          // Active if exact match or starts with (for nested routes like /interviewer/jobs/...)
          const isActive = location.pathname === item.href ||
            (item.href !== '/applicant' && item.href !== '/interviewer' && location.pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              to={item.href}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-primary'
                  : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              )}
            >
              <item.icon className={cn('h-5 w-5 shrink-0', isActive && 'text-sidebar-primary')} />
              {!collapsed && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* User Section */}
      <div className="border-t border-sidebar-border p-3 space-y-2">{!collapsed && user && (
        <div className="flex items-center gap-3 px-3 py-2 mb-2">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt="Avatar"
              className="h-8 w-8 rounded-full border-2 border-sidebar-primary"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground text-xs font-semibold">
              {user.email?.[0].toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate">{user.displayName || 'User'}</p>
            <p className="text-xs text-sidebar-foreground/60 truncate">{user.email}</p>
          </div>
        </div>
      )}
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
