import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Calendar,
  Inbox,
  FileText,
  Video,
  CheckCircle,
  Clock,
  ScrollText,
  Briefcase,
  Wifi,
} from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { Link, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';

export default function InterviewerDashboard() {
  const navigate = useNavigate();
  const [pendingInterviews, setPendingInterviews] = useState<any[]>([]);
  const [myInterviews, setMyInterviews] = useState<any[]>([]);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [transcriptModal, setTranscriptModal] = useState<{ open: boolean; interviewId: string | null; transcripts: any[] }>({
    open: false,
    interviewId: null,
    transcripts: []
  });
  const [loadingTranscripts, setLoadingTranscripts] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const { authFetch } = await import('@/utils/authFetch');

      const [profileResponse, pendingResponse, myResponse] = await Promise.all([
        authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`),
        authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/pending`),
        authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/my`),
      ]);

      if (profileResponse.ok) setUserProfile(await profileResponse.json());
      if (pendingResponse.ok) setPendingInterviews(await pendingResponse.json());
      if (myResponse.ok) setMyInterviews(await myResponse.json());
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleAcceptInterview = async (interviewId: string) => {
    try {
      const { authFetch } = await import('@/utils/authFetch');
      const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/${interviewId}/accept`, {
        method: 'PUT'
      });

      if (response.ok) {
        // Store latest interview ID for "Join Latest" button
        localStorage.setItem('interviewId', interviewId);
        toast.success('Interview accepted!');
        navigate(`/interview/${interviewId}`, { replace: true });
      } else {
        toast.error('Failed to accept interview');
      }
    } catch (error) {
      console.error('Error accepting interview:', error);
      toast.error('Failed to accept interview');
    }
  };

  const handleJoinInterview = () => {
    const interviewId = localStorage.getItem('interviewId');
    if (interviewId) {
      navigate(`/interview/${interviewId}`);
    } else {
      toast.error('No active interview found');
    }
  };

  const handleViewTranscript = async (interviewId: string) => {
    setTranscriptModal({ open: true, interviewId, transcripts: [] });
    setLoadingTranscripts(true);
    try {
      const { authFetch } = await import('@/utils/authFetch');
      const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/transcripts/${interviewId}`);
      if (response.ok) {
        const data = await response.json();
        setTranscriptModal(prev => ({ ...prev, transcripts: data }));
      } else {
        toast.error('Could not load transcript');
      }
    } catch {
      toast.error('Failed to fetch transcript');
    } finally {
      setLoadingTranscripts(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700 border-green-200';
      case 'ongoing':   return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'pending':   return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'cancelled': return 'bg-red-100 text-red-700 border-red-200';
      default:          return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <DashboardLayout role="interviewer">
      <div className="space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold">Welcome {userProfile?.name || 'User'}!</h1>
              <Badge variant="outline" className="gap-1 text-xs bg-green-50 text-green-700 border-green-200">
                <Wifi className="h-3 w-3" />
                Live
              </Badge>
            </div>
            <p className="text-muted-foreground">
              {userProfile?.post && userProfile?.organization
                ? `${userProfile.post} @ ${userProfile.organization}`
                : 'Manage your interviews and review candidates'}
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" className="gap-2" asChild>
              <Link to="/interviewer/post-job">
                <Briefcase className="h-4 w-4" />
                Post a Job
              </Link>
            </Button>
            <Button onClick={handleJoinInterview} className="gap-2">
              <Video className="h-4 w-4" />
              Join Latest Interview
            </Button>
          </div>
        </div>

        {/* Incoming Requests */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Inbox className="h-5 w-5" />
            Incoming Requests
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {loading ? (
              <div className="rounded-xl border bg-card p-8 text-center col-span-full">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-2" />
                <p className="text-muted-foreground">Loading requests...</p>
              </div>
            ) : pendingInterviews.length > 0 ? (
              pendingInterviews.map((interview) => (
                <div key={interview._id} className="rounded-xl border bg-card p-5 shadow-card transition-card hover-lift">
                  <div className="space-y-3">
                    <div>
                      <h3 className="font-semibold text-lg">
                        {interview.applicantId?.name || 'Applicant'}
                      </h3>
                      {interview.jobApplicationId?.jobPostingId ? (
                        <p className="text-sm font-medium text-primary mt-1 border-t pt-1">
                          Applied for: {interview.jobApplicationId.jobPostingId.title}
                        </p>
                      ) : (
                        <p className="text-sm text-muted-foreground border-t pt-1 mt-1">
                          {interview.applicantId?.post || 'General Interview'}
                        </p>
                      )}
                      {interview.applicantId?.organization && (
                        <p className="text-sm text-muted-foreground">{interview.applicantId.organization}</p>
                      )}
                      {interview.applicantId?.email && (
                        <p className="text-xs text-muted-foreground mt-1">{interview.applicantId.email}</p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1">
                        {new Date(interview.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                      {interview.scheduledAt && (
                        <p className="text-xs font-medium text-primary flex items-center gap-1 mt-1">
                          <Calendar className="h-3 w-3" />
                          Scheduled: {new Date(interview.scheduledAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      )}
                    </div>
                    <Button
                      onClick={() => handleAcceptInterview(interview._id)}
                      className="w-full gap-2"
                      size="sm"
                    >
                      <CheckCircle className="h-4 w-4" />
                      Accept Interview
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border bg-card p-8 text-center col-span-full">
                <Inbox className="mx-auto h-10 w-10 text-muted-foreground mb-2" />
                <p className="text-muted-foreground">No interview requests</p>
              </div>
            )}
          </div>
        </div>

        {/* My Interviews History */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Clock className="h-5 w-5" />
            My Interview History
          </h2>
          {loading ? (
            <div className="rounded-xl border bg-card p-8 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
            </div>
          ) : myInterviews.length > 0 ? (
            <div className="space-y-3">
              {myInterviews.map((interview) => (
                <div key={interview._id} className="flex items-center justify-between rounded-lg border bg-card p-4 gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="font-medium text-sm truncate">
                      {interview.applicantId?.name || 'Applicant'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {interview.applicantId?.post}
                      {interview.applicantId?.organization && ` @ ${interview.applicantId.organization}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(interview.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className={cn('text-xs capitalize border', getStatusColor(interview.status))}>
                      {interview.status}
                    </Badge>
                    {interview.status === 'completed' && (
                      <>
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/report/${interview._id}`}>
                            <FileText className="h-3 w-3 mr-1" />
                            Report
                          </Link>
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleViewTranscript(interview._id)}>
                          <ScrollText className="h-3 w-3 mr-1" />
                          Transcript
                        </Button>
                      </>
                    )}
                    {interview.status === 'ongoing' && (
                      <Button size="sm" onClick={() => navigate(`/interview/${interview._id}`)}>
                        <Video className="h-3 w-3 mr-1" />
                        Rejoin
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border bg-card p-8 text-center">
              <Calendar className="mx-auto h-10 w-10 text-muted-foreground mb-2" />
              <p className="text-muted-foreground">No interviews yet</p>
            </div>
          )}
        </div>

      </div>

      {/* Transcript Viewer Modal */}
      <Dialog
        open={transcriptModal.open}
        onOpenChange={(open) => setTranscriptModal(prev => ({ ...prev, open }))}
      >
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScrollText className="h-5 w-5" />
              Interview Transcript
            </DialogTitle>
          </DialogHeader>

          {loadingTranscripts ? (
            <div className="flex justify-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : transcriptModal.transcripts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <ScrollText className="mx-auto h-10 w-10 mb-2 opacity-40" />
              <p>No transcript available for this interview.</p>
            </div>
          ) : (
            <div className="space-y-4 mt-2">
              {transcriptModal.transcripts.map((entry: any, index: number) => (
                <div key={index} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      'text-xs font-semibold uppercase px-2 py-0.5 rounded',
                      entry.speaker === 'interviewer'
                        ? 'bg-primary/10 text-primary'
                        : 'bg-accent/10 text-accent-foreground'
                    )}>
                      {entry.speaker}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(entry.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground pl-2 border-l-2 border-muted">
                    {entry.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
