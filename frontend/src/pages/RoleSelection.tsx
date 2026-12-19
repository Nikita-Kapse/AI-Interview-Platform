import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Shield, User, Briefcase } from 'lucide-react';
import { toast } from 'sonner';
import { auth } from '@/firebase';

export default function RoleSelection() {
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleRoleSelection = async (role: 'applicant' | 'interviewer') => {
        setLoading(true);
        try {
            const currentUser = auth.currentUser;

            if (!currentUser) {
                toast.error('Please sign in first');
                navigate('/login');
                return;
            }

            // Call /api/users to create or fetch user in MongoDB
            const { authFetch } = await import('@/utils/authFetch');
            const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users`, {
                method: 'POST',
                body: JSON.stringify({
                    firebaseUid: currentUser.uid,
                    email: currentUser.email,
                    role: role,
                }),
            });

            const data = await response.json();

            // Save MongoDB user ID to localStorage
            localStorage.setItem('userMongoId', data._id);
            localStorage.setItem('userRole', role);

            toast.success(`Role selected: ${role === 'applicant' ? 'Applicant' : 'Interviewer'}`);

            if (role === 'applicant') {
                navigate('/applicant');
            } else {
                navigate('/interviewer');
            }
        } catch (error) {
            console.error('Error saving role:', error);
            toast.error('Failed to save role');
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-accent/5">
            <div className="w-full max-w-4xl px-4">
                {/* Header */}
                <div className="text-center mb-12">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                        <Shield className="h-8 w-8 text-primary" />
                    </div>
                    <h1 className="text-3xl font-bold mb-2">Choose Your Role</h1>
                    <p className="text-muted-foreground">Select how you want to use the platform</p>
                </div>

                {/* Role Cards */}
                <div className="grid gap-6 md:grid-cols-2">
                    {/* Applicant Card */}
                    <button
                        onClick={() => handleRoleSelection('applicant')}
                        disabled={loading}
                        className="group relative overflow-hidden rounded-2xl border-2 bg-card p-8 text-left transition-all hover:border-primary hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <div className="flex flex-col items-center text-center space-y-4">
                            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 group-hover:bg-primary/20 transition-colors">
                                <User className="h-10 w-10 text-primary" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold mb-2">Applicant</h2>
                                <p className="text-sm text-muted-foreground">
                                    Looking for interview opportunities and practice sessions
                                </p>
                            </div>
                            <ul className="text-sm text-muted-foreground space-y-2 mt-4">
                                <li className="flex items-center gap-2">
                                    <div className="h-1.5 w-1.5 rounded-full bg-primary"></div>
                                    Request interviews
                                </li>
                                <li className="flex items-center gap-2">
                                    <div className="h-1.5 w-1.5 rounded-full bg-primary"></div>
                                    AI mock interviews
                                </li>
                                <li className="flex items-center gap-2">
                                    <div className="h-1.5 w-1.5 rounded-full bg-primary"></div>
                                    View reports and feedback
                                </li>
                            </ul>
                            <Button
                                className="w-full mt-6"
                                size="lg"
                                disabled={loading}
                            >
                                Continue as Applicant
                            </Button>
                        </div>
                    </button>

                    {/* Interviewer Card */}
                    <button
                        onClick={() => handleRoleSelection('interviewer')}
                        disabled={loading}
                        className="group relative overflow-hidden rounded-2xl border-2 bg-card p-8 text-left transition-all hover:border-primary hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <div className="flex flex-col items-center text-center space-y-4">
                            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 group-hover:bg-primary/20 transition-colors">
                                <Briefcase className="h-10 w-10 text-primary" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold mb-2">Interviewer</h2>
                                <p className="text-sm text-muted-foreground">
                                    Conduct interviews and evaluate candidates
                                </p>
                            </div>
                            <ul className="text-sm text-muted-foreground space-y-2 mt-4">
                                <li className="flex items-center gap-2">
                                    <div className="h-1.5 w-1.5 rounded-full bg-primary"></div>
                                    Review interview requests
                                </li>
                                <li className="flex items-center gap-2">
                                    <div className="h-1.5 w-1.5 rounded-full bg-primary"></div>
                                    Schedule interviews
                                </li>
                                <li className="flex items-center gap-2">
                                    <div className="h-1.5 w-1.5 rounded-full bg-primary"></div>
                                    Generate reports
                                </li>
                            </ul>
                            <Button
                                className="w-full mt-6"
                                size="lg"
                                disabled={loading}
                            >
                                Continue as Interviewer
                            </Button>
                        </div>
                    </button>
                </div>
            </div>
        </div>
    );
}
