import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { ChevronLeft, CheckCircle, XCircle, Video, Users } from 'lucide-react';
import { toast } from 'sonner';
import { authFetch } from '@/utils/authFetch';

export default function JobApplicants() {
  const { jobId } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleDialog, setScheduleDialog] = useState<{
    open: boolean;
    applicantId: string;
    applicationId: string;
  } | null>(null);
  const [scheduleTime, setScheduleTime] = useState('');
  const [invitingFor, setInvitingFor] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [jobRes, appsRes] = await Promise.all([
          authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs/${jobId}`),
          authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs/${jobId}/applications`)
        ]);
        if (jobRes.ok) setJob(await jobRes.json());
        if (appsRes.ok) setApplications(await appsRes.json());
      } catch {
        toast.error('Failed to load applicants');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [jobId]);

  const handleInvite = async () => {
    if (!scheduleDialog) return;
    const { applicantId, applicationId } = scheduleDialog;
    setInvitingFor(applicationId);
    setScheduleDialog(null);

    try {
      const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/invite`, {
        method: 'POST',
        body: JSON.stringify({
          applicantId,
          jobApplicationId: applicationId,
          scheduledAt: scheduleTime || null
        })
      });

      if (res.ok) {
        const interview = await res.json();
        toast.success(scheduleTime
          ? `Interview scheduled for ${new Date(scheduleTime).toLocaleString()}`
          : 'Interview invite sent!'
        );
        setApplications(prev =>
          prev.map(a => a._id === applicationId
            ? { ...a, interviewId: interview._id, status: 'interview_requested' }
            : a
          )
        );
        setScheduleTime('');
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to send invite');
      }
    } catch {
      toast.error('Failed to send invite');
    } finally {
      setInvitingFor(null);
    }
  };

  const getScoreColor = (score: number | null) => {
    if (score === null) return 'text-muted-foreground';
    if (score >= 80) return 'text-green-600';
    if (score >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getProgressClass = (score: number | null) => {
    if (score === null) return '';
    if (score >= 80) return '[&>div]:bg-green-500';
    if (score >= 50) return '[&>div]:bg-yellow-500';
    return '[&>div]:bg-red-500';
  };

  const recBadge: Record<string, { label: string; cls: string }> = {
    strong_match:  { label: 'Strong Match',  cls: 'bg-green-100 text-green-700 border-green-200' },
    good_match:    { label: 'Good Match',    cls: 'bg-blue-100 text-blue-700 border-blue-200' },
    partial_match: { label: 'Partial Match', cls: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
    poor_match:    { label: 'Poor Match',    cls: 'bg-red-100 text-red-700 border-red-200' },
  };

  return (
    <DashboardLayout role="interviewer">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/interviewer/jobs')}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{job?.title || 'Applicants'}</h1>
            <p className="text-muted-foreground">
              {job?.company} · {applications.length} applicant{applications.length !== 1 ? 's' : ''} · sorted by match score
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : applications.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground border rounded-xl">
            <Users className="mx-auto h-12 w-12 mb-3 opacity-30" />
            <p className="text-lg font-medium">No applications yet</p>
            <p className="text-sm">Share this job posting to start receiving applications</p>
          </div>
        ) : (
          <div className="space-y-4">
            {applications.map((app, idx) => {
              const rec = app.matchAnalysis?.recommendation
                ? recBadge[app.matchAnalysis.recommendation]
                : null;

              return (
                <div key={app._id} className="rounded-xl border bg-card p-5 space-y-4">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
                        {idx + 1}
                      </div>
                      <div>
                        <h3 className="font-semibold">{app.applicantId?.name || 'Applicant'}</h3>
                        <p className="text-sm text-muted-foreground">{app.applicantId?.email}</p>
                        {app.applicantId?.post && (
                          <p className="text-xs text-muted-foreground">
                            {app.applicantId.post}
                            {app.applicantId.organization && ` @ ${app.applicantId.organization}`}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge variant="outline" className="capitalize">
                        {app.status.replace(/_/g, ' ')}
                      </Badge>
                      {rec && <Badge variant="outline" className={rec.cls}>{rec.label}</Badge>}
                    </div>
                  </div>

                  {/* Match Score */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Resume Match</span>
                      {app.matchScore !== null ? (
                        <span className={`text-sm font-bold ${getScoreColor(app.matchScore)}`}>
                          {app.matchScore}/100
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground animate-pulse">Scoring...</span>
                      )}
                    </div>
                    <Progress value={app.matchScore ?? 0} className={`h-2 ${getProgressClass(app.matchScore)}`} />
                  </div>

                  {/* AI Summary */}
                  {app.matchAnalysis?.summary && (
                    <p className="text-sm text-muted-foreground">{app.matchAnalysis.summary}</p>
                  )}

                  {/* Skills */}
                  {(app.matchAnalysis?.matchedSkills?.length > 0 || app.matchAnalysis?.missingSkills?.length > 0) && (
                    <div className="grid grid-cols-2 gap-4">
                      {app.matchAnalysis?.matchedSkills?.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-green-700 mb-1 flex items-center gap-1">
                            <CheckCircle className="h-3 w-3" /> Matched Skills
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {app.matchAnalysis.matchedSkills.slice(0, 6).map((s: string) => (
                              <Badge key={s} variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">{s}</Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      {app.matchAnalysis?.missingSkills?.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-red-700 mb-1 flex items-center gap-1">
                            <XCircle className="h-3 w-3" /> Missing Skills
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {app.matchAnalysis.missingSkills.slice(0, 6).map((s: string) => (
                              <Badge key={s} variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200">{s}</Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-2 pt-1">
                    {app.interviewId ? (
                      <Button size="sm" variant="outline" onClick={() => navigate(`/interview/${app.interviewId}`)}>
                        <Video className="h-3 w-3 mr-1" /> View Interview
                      </Button>
                    ) : app.status === 'applied' && (
                      <Button
                        size="sm"
                        disabled={invitingFor === app._id}
                        onClick={() => setScheduleDialog({ open: true, applicantId: app.applicantId._id, applicationId: app._id })}
                      >
                        <Video className="h-3 w-3 mr-1" />
                        {invitingFor === app._id ? 'Sending...' : 'Invite to Interview'}
                      </Button>
                    )}
                  </div>

                  {/* Cover Note */}
                  {app.coverNote && (
                    <div className="rounded-lg bg-muted/40 px-4 py-3">
                      <p className="text-xs font-medium text-muted-foreground mb-1">Cover Note</p>
                      <p className="text-sm">{app.coverNote}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Schedule Invite Dialog */}
      <Dialog
        open={!!scheduleDialog?.open}
        onOpenChange={(open) => { if (!open) { setScheduleDialog(null); setScheduleTime(''); } }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Invite for Interview</DialogTitle>
            <DialogDescription>
              Optionally pick a scheduled date/time, or send an immediate invite.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <label className="text-sm font-medium">Scheduled Time (optional)</label>
              <input
                type="datetime-local"
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                value={scheduleTime}
                onChange={e => setScheduleTime(e.target.value)}
                min={new Date().toISOString().slice(0, 16)}
              />
              <p className="text-xs text-muted-foreground mt-1">Leave empty for immediate invite.</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => { setScheduleDialog(null); setScheduleTime(''); }}>
                Cancel
              </Button>
              <Button className="flex-1" onClick={handleInvite}>
                Send Invite
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
