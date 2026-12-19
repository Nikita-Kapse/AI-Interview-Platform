import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/firebase';

interface AuthContextType {
    user: User | null;
    loading: boolean;
    userRole: 'applicant' | 'interviewer' | null;
    userMongoId: string | null;
    refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    loading: true,
    userRole: null,
    userMongoId: null,
    refreshUser: async () => {}
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [userRole, setUserRole] = useState<'applicant' | 'interviewer' | null>(null);
    const [userMongoId, setUserMongoId] = useState<string | null>(null);

    const fetchUserProfile = async (firebaseUser: User) => {
        try {
            const token = await firebaseUser.getIdToken();
            const response = await fetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (response.ok) {
                const data = await response.json();
                setUserRole(data.role);
                setUserMongoId(data._id);
                localStorage.setItem('userRole', data.role);
                localStorage.setItem('userMongoId', data._id);
            } else {
                // 404 = new user (not registered yet) — clear cached role
                setUserRole(null);
                setUserMongoId(null);
            }
        } catch {
            // Network error — fall back to cached localStorage values
            const cached = localStorage.getItem('userRole') as 'applicant' | 'interviewer' | null;
            setUserRole(cached);
            setUserMongoId(localStorage.getItem('userMongoId'));
        }
    };

    const refreshUser = async () => {
        if (user) await fetchUserProfile(user);
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            setUser(currentUser);
            if (currentUser) {
                await fetchUserProfile(currentUser);
            } else {
                setUserRole(null);
                setUserMongoId(null);
                localStorage.removeItem('userRole');
                localStorage.removeItem('userMongoId');
            }
            setLoading(false);
        });
        return () => unsubscribe();
    }, []);

    return (
        <AuthContext.Provider value={{ user, loading, userRole, userMongoId, refreshUser }}>
            {children}
        </AuthContext.Provider>
    );
}
