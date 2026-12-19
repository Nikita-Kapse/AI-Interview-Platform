import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger
} from '@/components/ui/alert-dialog';
import { Briefcase, Plus, Users, Eye, EyeOff, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { authFetch } from '@/utils/authFetch';

export default function MyJobs() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs/mine`);
        if (res.ok) setJobs(await res.json());
      } catch {
        toast.error('Failed to load jobs');
      } finally {
        setLoading(false);
      }
    };
    fetchJobs();
  }, []);

  const handleToggle = async (jobId: string) => {
    try {
      const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs/${jobId}/close`, { method: 'PUT' });
      if (res.ok) {
        const updated = await res.json();
        setJobs(prev => prev.map(j => j._id === jobId ? { ...j, isOpen: updated.isOpen } : j));
        toast.success(updated.isOpen ? 'Job reopened' : 'Job closed');
      }
    } catch { toast.error('Failed to update job'); }
  };

  const handleDelete = async (jobId: string) => {
    try {
      const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs/${jobId}`, { method: 'DELETE' });
      if (res.ok) {
        setJobs(prev => prev.filter(j => j._id !== jobId));
        toast.success('Job deleted');
      }
    } catch { toast.error('Failed to delete job'); }
  };

  return (
    <DashboardLayout role="interviewer">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Briefcase className="h-6 w-6" /> My Job Postings
            </h1>
            <p className="text-muted-foreground">Manage your open positions and review applicants</p>
          </div>
          <Button className="gap-2" onClick={() => navigate('/interviewer/post-job')}>
            <Plus className="h-4 w-4" /> Post New Job
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground border rounded-xl">
            <Briefcase className="mx-auto h-12 w-12 mb-3 opacity-30" />
            <p className="text-lg font-medium">No job postings yet</p>
            <p className="text-sm mb-4">Create your first posting to start receiving applications</p>
            <Button onClick={() => navigate('/interviewer/post-job')} className="gap-2">
              <Plus className="h-4 w-4" /> Post a Job
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {jobs.map(job => (
              <div key={job._id} className="rounded-xl border bg-card p-5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-base">{job.title}</h3>
                      <Badge variant="outline" className={job.isOpen
                        ? 'bg-green-100 text-green-700 border-green-200'
                        : 'bg-gray-100 text-gray-500 border-gray-200'}>
                        {job.isOpen ? 'Open' : 'Closed'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{job.company} · {job.location} · {job.employmentType}</p>
                    <p className="text-xs text-muted-foreground">
                      Posted {new Date(job.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                    <div className="flex items-center gap-1 text-sm text-primary font-medium mt-1">
                      <Users className="h-4 w-4" />
                      {job.applicantCount ?? 0} applicant{job.applicantCount !== 1 ? 's' : ''}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap shrink-0">
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/interviewer/jobs/${job._id}/applicants`}>
                        <Users className="h-3 w-3 mr-1" /> View Applicants
                      </Link>
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleToggle(job._id)} className="gap-1">
                      {job.isOpen ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {job.isOpen ? 'Close' : 'Reopen'}
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" className="text-destructive hover:bg-destructive/10 gap-1">
                          <Trash2 className="h-3 w-3" /> Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Job Posting?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently delete "{job.title}". This cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            onClick={() => handleDelete(job._id)}
                          >Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-3 line-clamp-2">
                  {job.description?.slice(0, 200)}...
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
