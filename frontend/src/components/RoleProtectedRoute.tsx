import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface RoleProtectedRouteProps {
    children: React.ReactNode;
    requiredRole: 'applicant' | 'interviewer';
}

export function RoleProtectedRoute({ children, requiredRole }: RoleProtectedRouteProps) {
    const { user, loading, userRole } = useAuth();

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <div className="text-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
                    <p className="mt-4 text-sm text-muted-foreground">Loading...</p>
                </div>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    // Use context-based role (server-verified), not tamper-able localStorage
    if (userRole !== requiredRole) {
        return <Navigate to="/login" replace />;
    }

    return <>{children}</>;
}
