import { useState, useEffect, useCallback } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, Video, Clock, CheckCircle, XCircle, Briefcase } from 'lucide-react';
import { toast } from 'sonner';
import { authFetch } from '@/utils/authFetch';

export default function MyApplications() {
  const navigate = useNavigate();
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestingInterviewFor, setRequestingInterviewFor] = useState<string | null>(null);

  const fetchApplications = useCallback(async () => {
    try {
      const res = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/applications/mine`);
      if (res.ok) {
        const data = await res.json();
        setApplications(data);
        return data;
      }
    } catch {
      // silent
    }
    return [];
  }, []);

  useEffect(() => {
    fetchApplications().finally(() => setLoading(false));

    // Poll every 5s while any application has null score
    const interval = setInterval(async () => {
      const data = await fetchApplications();
      const allScored = data.every((a: any) => a.matchScore !== null);
      if (allScored) clearInterval(interval);
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchApplications]);

  const handleRequestInterview = async (applicationId: string) => {
    setRequestingInterviewFor(applicationId);
    try {
      const res = await authFetch(
        `${import.meta.env.VITE_GATEWAY_URL}/api/applications/${applicationId}/request-interview`,
        { method: 'POST' }
      );
      if (res.ok) {
        const data = await res.json();
        toast.success('Interview requested!');
        navigate(`/interview/${data.interview._id}`);
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to request interview');
      }
    } catch {
      toast.error('Failed to request interview');
    } finally {
      setRequestingInterviewFor(null);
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

  const recommendationLabel: Record<string, { label: string; cls: string }> = {
    strong_match:  { label: 'Strong Match',  cls: 'bg-green-100 text-green-700 border-green-200' },
    good_match:    { label: 'Good Match',    cls: 'bg-blue-100 text-blue-700 border-blue-200' },
    partial_match: { label: 'Partial Match', cls: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
    poor_match:    { label: 'Poor Match',    cls: 'bg-red-100 text-red-700 border-red-200' },
  };

  return (
    <DashboardLayout role="applicant">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">My Applications</h1>
          <p className="text-muted-foreground">Track your job applications and resume match scores</p>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : applications.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground border rounded-xl">
            <FileText className="mx-auto h-12 w-12 mb-3 opacity-30" />
            <p>You haven't applied to any jobs yet.</p>
            <Button className="mt-4 gap-2" asChild>
              <Link to="/jobs">
                <Briefcase className="h-4 w-4" />
                Browse Job Board
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {applications.map((app) => {
              const rec = app.matchAnalysis?.recommendation
                ? recommendationLabel[app.matchAnalysis.recommendation]
                : null;

              return (
                <div key={app._id} className="rounded-xl border bg-card p-5 space-y-4">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-semibold text-base">
                        {app.jobPostingId?.title || 'Job Title'}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {app.jobPostingId?.company}
                        {app.jobPostingId?.location && ` · ${app.jobPostingId.location}`}
                      </p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <Clock className="h-3 w-3" />
                        Applied {new Date(app.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge variant="outline" className="capitalize">
                        {app.status.replace(/_/g, ' ')}
                      </Badge>
                      {rec && (
                        <Badge variant="outline" className={rec.cls}>{rec.label}</Badge>
                      )}
                    </div>
                  </div>

                  {/* Match Score */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Resume Match Score</span>
                      {app.matchScore !== null ? (
                        <span className={`text-sm font-bold ${getScoreColor(app.matchScore)}`}>
                          {app.matchScore}/100
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground animate-pulse">Scoring in progress...</span>
                      )}
                    </div>
                    <Progress
                      value={app.matchScore ?? 0}
                      className={`h-2 ${getProgressClass(app.matchScore)}`}
                    />
                  </div>

                  {/* Summary */}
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
                    {app.status === 'applied' && (
                      <Button
                        size="sm"
                        disabled={requestingInterviewFor === app._id}
                        onClick={() => handleRequestInterview(app._id)}
                      >
                        <Video className="h-3 w-3 mr-1" />
                        {requestingInterviewFor === app._id ? 'Requesting...' : 'Request Interview'}
                      </Button>
                    )}
                    {app.interviewId && (
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/interview/${app.interviewId}`}>
                          <Video className="h-3 w-3 mr-1" /> View Interview
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
