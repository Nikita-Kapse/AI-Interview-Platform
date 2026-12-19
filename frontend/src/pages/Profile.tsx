import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Shield, ArrowLeft, Edit, X } from 'lucide-react';
import { toast } from 'sonner';

export default function Profile() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [user, setUser] = useState<any>(null);
    const [formData, setFormData] = useState({
        name: '',
        age: '',
        post: '',
        organization: ''
    });

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const { authFetch } = await import('@/utils/authFetch');
                const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`);

                if (response.ok) {
                    const data = await response.json();
                    setUser(data);
                    setFormData({
                        name: data.name || '',
                        age: data.age?.toString() || '',
                        post: data.post || '',
                        organization: data.organization || ''
                    });
                }
            } catch (error) {
                console.error('Error fetching profile:', error);
                toast.error('Failed to load profile');
                navigate('/login');
            } finally {
                setFetching(false);
            }
        };

        fetchProfile();
    }, [navigate]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const { authFetch } = await import('@/utils/authFetch');
            const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/profile`, {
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

            const updatedUser = await response.json();
            setUser(updatedUser);
            setIsEditing(false);
            toast.success('Profile updated successfully!');
        } catch (error: any) {
            toast.error(error.message || 'Failed to update profile');
        } finally {
            setLoading(false);
        }
    };

    const handleCancel = () => {
        setFormData({
            name: user?.name || '',
            age: user?.age?.toString() || '',
            post: user?.post || '',
            organization: user?.organization || ''
        });
        setIsEditing(false);
    };

    const handleBack = () => {
        const userRole = localStorage.getItem('userRole');
        if (userRole === 'applicant') {
            navigate('/applicant');
        } else if (userRole === 'interviewer') {
            navigate('/interviewer');
        } else {
            navigate('/');
        }
    };

    if (fetching) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-accent/5">
                <div className="text-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto"></div>
                    <p className="mt-4 text-sm text-muted-foreground">Loading profile...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-accent/5 p-4">
            <div className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 shadow-xl">
                <div className="flex items-center gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleBack}
                        className="rounded-full"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div className="flex-1 text-center">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                            <Shield className="h-8 w-8 text-primary" />
                        </div>
                        <h1 className="text-2xl font-bold">{isEditing ? 'Edit Profile' : 'Profile'}</h1>
                        <p className="text-sm text-muted-foreground mt-2">
                            {isEditing ? 'Update your information' : 'View your information'}
                        </p>
                    </div>
                    <div className="w-10"></div>
                </div>

                {!isEditing ? (
                    <div className="space-y-4">
                        {/* Read-only view */}
                        <div className="space-y-3">
                            <div className="rounded-lg border bg-background p-4">
                                <p className="text-xs text-muted-foreground mb-1">Name</p>
                                <p className="font-medium">{user?.name || 'Not set'}</p>
                            </div>

                            <div className="rounded-lg border bg-background p-4">
                                <p className="text-xs text-muted-foreground mb-1">Age</p>
                                <p className="font-medium">{user?.age || 'Not set'}</p>
                            </div>

                            <div className="rounded-lg border bg-background p-4">
                                <p className="text-xs text-muted-foreground mb-1">Post</p>
                                <p className="font-medium">{user?.post || 'Not set'}</p>
                            </div>

                            <div className="rounded-lg border bg-background p-4">
                                <p className="text-xs text-muted-foreground mb-1">Organization</p>
                                <p className="font-medium">{user?.organization || 'Not set'}</p>
                            </div>
                        </div>

                        <Button
                            onClick={() => setIsEditing(true)}
                            className="w-full gap-2"
                        >
                            <Edit className="h-4 w-4" />
                            Edit Profile
                        </Button>
                    </div>
                ) : (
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

                        <div className="flex gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleCancel}
                                className="flex-1 gap-2"
                                disabled={loading}
                            >
                                <X className="h-4 w-4" />
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                className="flex-1"
                                disabled={loading}
                            >
                                {loading ? 'Saving...' : 'Save'}
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
