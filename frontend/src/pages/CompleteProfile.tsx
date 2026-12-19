import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Shield } from 'lucide-react';
import { toast } from 'sonner';
import { auth } from '@/firebase';

export default function CompleteProfile() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        age: '',
        post: '',
        organization: ''
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const { authFetch } = await import('@/utils/authFetch');
            const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`, {
                method: 'PUT',
                body: JSON.stringify({
                    name: formData.name,
                    age: formData.age ? parseInt(formData.age) : undefined,
                    post: formData.post,
                    organization: formData.organization
                })
            });

            if (!response.ok) {
                throw new Error('Failed to update profile');
            }

            toast.success('Profile updated successfully!');

            const userRole = localStorage.getItem('userRole');
            if (userRole === 'applicant') {
                navigate('/applicant');
            } else if (userRole === 'interviewer') {
                navigate('/interviewer');
            } else {
                navigate('/select-role');
            }
        } catch (error: any) {
            toast.error(error.message || 'Failed to update profile');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-accent/5">
            <div className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 shadow-xl">
                <div className="text-center">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                        <Shield className="h-8 w-8 text-primary" />
                    </div>
                    <h1 className="text-2xl font-bold">Complete Your Profile</h1>
                    <p className="text-sm text-muted-foreground mt-2">
                        Help us know you better
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                        <label htmlFor="name" className="text-sm font-medium">
                            Name
                        </label>
                        <input
                            id="name"
                            type="text"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            className="w-full rounded-lg border bg-background px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter your name"
                        />
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="age" className="text-sm font-medium">
                            Age
                        </label>
                        <input
                            id="age"
                            type="number"
                            value={formData.age}
                            onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                            className="w-full rounded-lg border bg-background px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter your age"
                        />
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="post" className="text-sm font-medium">
                            Post
                        </label>
                        <input
                            id="post"
                            type="text"
                            value={formData.post}
                            onChange={(e) => setFormData({ ...formData, post: e.target.value })}
                            className="w-full rounded-lg border bg-background px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter your position"
                        />
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="organization" className="text-sm font-medium">
                            Organization
                        </label>
                        <input
                            id="organization"
                            type="text"
                            value={formData.organization}
                            onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                            className="w-full rounded-lg border bg-background px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                            placeholder="Enter your organization"
                        />
                    </div>

                    <Button
                        type="submit"
                        className="w-full"
                        disabled={loading}
                    >
                        {loading ? 'Updating...' : 'Complete Profile'}
                    </Button>
                </form>
            </div>
        </div>
    );
}
