import { useState, useEffect, useRef } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '@/components/ui/dialog';
import { Briefcase, Search, Building, MapPin, Upload, CheckCircle, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { authFetch } from '@/utils/authFetch';
import { auth } from '@/firebase';

export default function JobBoard() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [myApplications, setMyApplications] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [applyDialog, setApplyDialog] = useState<{ open: boolean; job: any | null }>({ open: false, job: null });
  const [coverNote, setCoverNote] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [applying, setApplying] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [jobsRes, appsRes] = await Promise.all([
          authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs`),
          authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/applications/mine`)
        ]);
        if (jobsRes.ok) setJobs(await jobsRes.json());
        if (appsRes.ok) {
          const apps = await appsRes.json();
          setMyApplications(apps.map((a: any) => a.jobPostingId?._id || a.jobPostingId));
        }
      } catch {
        toast.error('Failed to load job board');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const filteredJobs = jobs.filter(j =>
    j.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    j.company?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleApply = async () => {
    if (!resumeFile) { toast.error('Please upload your resume PDF'); return; }
    if (!applyDialog.job) return;

    setApplying(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const formData = new FormData();
      formData.append('resumePdf', resumeFile);
      if (coverNote.trim()) formData.append('coverNote', coverNote.trim());

      const response = await fetch(
        `${import.meta.env.VITE_GATEWAY_URL}/api/jobs/${applyDialog.job._id}/apply`,
        {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        }
      );

      if (!response.ok) {
        const err = await response.json();
        toast.error(err.error || 'Failed to submit application');
        return;
      }

      setMyApplications(prev => [...prev, applyDialog.job._id]);
      setApplyDialog({ open: false, job: null });
      setCoverNote('');
      setResumeFile(null);
      toast.success('Application submitted! Scoring your resume in the background...');
    } catch {
      toast.error('Failed to submit application');
    } finally {
      setApplying(false);
    }
  };

  const employmentBadgeColor = (type: string) => {
    const map: Record<string, string> = {
      'full-time': 'bg-green-100 text-green-700',
      'part-time': 'bg-blue-100 text-blue-700',
      'contract': 'bg-orange-100 text-orange-700',
      'internship': 'bg-purple-100 text-purple-700'
    };
    return map[type] || 'bg-gray-100 text-gray-700';
  };

  return (
    <DashboardLayout role="applicant">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Briefcase className="h-6 w-6" /> Job Board
            </h1>
            <p className="text-muted-foreground">Browse open positions and apply with your resume</p>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by title or company..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Briefcase className="mx-auto h-12 w-12 mb-3 opacity-30" />
            <p className="text-lg font-medium">No open positions found</p>
            <p className="text-sm">Check back later or adjust your search</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredJobs.map(job => {
              const alreadyApplied = myApplications.includes(job._id);
              return (
                <div key={job._id} className="rounded-xl border bg-card p-5 shadow-card flex flex-col gap-3 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-base leading-tight">{job.title}</h3>
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <Building className="h-3 w-3" /> {job.company}
                      </p>
                    </div>
                    {alreadyApplied && (
                      <Badge className="bg-green-100 text-green-700 border-green-200 shrink-0">
                        <CheckCircle className="h-3 w-3 mr-1" /> Applied
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline" className={employmentBadgeColor(job.employmentType)}>
                      {job.employmentType}
                    </Badge>
                    {job.location && (
                      <Badge variant="outline" className="text-muted-foreground">
                        <MapPin className="h-3 w-3 mr-1" /> {job.location}
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-3">
                    {job.description?.slice(0, 200)}...
                  </p>

                  {job.interviewerId?.name && (
                    <p className="text-xs text-muted-foreground">
                      Posted by: <span className="font-medium">{job.interviewerId.name}</span>
                      {job.interviewerId.organization && ` @ ${job.interviewerId.organization}`}
                    </p>
                  )}

                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(job.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>

                  <Button
                    size="sm"
                    className="w-full mt-auto"
                    disabled={alreadyApplied}
                    onClick={() => {
                      setApplyDialog({ open: true, job });
                      setCoverNote('');
                      setResumeFile(null);
                    }}
                  >
                    {alreadyApplied ? 'Already Applied' : 'Apply Now'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={applyDialog.open} onOpenChange={(open) => setApplyDialog(prev => ({ ...prev, open }))}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Apply for {applyDialog.job?.title}</DialogTitle>
            <DialogDescription>
              Upload your resume PDF. We'll automatically score your match with this job description.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div>
              <label className="text-sm font-medium">Resume (PDF) *</label>
              <div
                className="mt-1 border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                {resumeFile ? (
                  <div className="flex items-center justify-center gap-2 text-green-600">
                    <CheckCircle className="h-5 w-5" />
                    <span className="text-sm font-medium">{resumeFile.name}</span>
                  </div>
                ) : (
                  <div className="text-muted-foreground">
                    <Upload className="h-8 w-8 mx-auto mb-2" />
                    <p className="text-sm">Click to upload resume PDF</p>
                    <p className="text-xs mt-1">Max 5MB, PDF only</p>
                  </div>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) setResumeFile(file);
                }}
              />
            </div>

            <div>
              <label className="text-sm font-medium">Cover Note (optional)</label>
              <Textarea
                placeholder="Why are you interested in this role?"
                value={coverNote}
                onChange={e => setCoverNote(e.target.value)}
                rows={3}
                className="mt-1"
              />
            </div>

            <Button
              className="w-full"
              onClick={handleApply}
              disabled={applying || !resumeFile}
            >
              {applying ? 'Submitting...' : 'Submit Application'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
