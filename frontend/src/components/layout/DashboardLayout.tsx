import { DashboardSidebar } from './DashboardSidebar';

interface DashboardLayoutProps {
  children: React.ReactNode;
  role: 'applicant' | 'interviewer';
}

export function DashboardLayout({ children, role }: DashboardLayoutProps) {
  return (
    <div className="flex min-h-screen w-full bg-background">
      <div className="relative">
        <DashboardSidebar role={role} />
      </div>
      <main className="flex-1 overflow-auto">
        <div className="container max-w-7xl py-8 px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
