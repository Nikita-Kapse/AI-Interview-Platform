import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { StatsCard } from '@/components/dashboard/StatsCard';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Calendar,
  Video,
  FileText,
  TrendingUp,
  Bot,
  Plus,
  User,
  Building,
  ChevronRight,
  Clock,
  Briefcase,
  Wifi,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { authFetch } from '@/utils/authFetch';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const computeMonthlyData = (interviews: any[]) => {
  const counts: Record<string, number> = {};
  interviews.forEach(i => {
    const d = new Date(i.createdAt);
    const key = MONTHS[d.getMonth()];
    counts[key] = (counts[key] || 0) + 1;
  });
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = MONTHS[d.getMonth()];
    return { month: key, interviews: counts[key] || 0 };
  });
};

export default function ApplicantDashboard() {
  const navigate = useNavigate();
  const [userProfile, setUserProfile] = useState<any>(null);
  const [interviewers, setInterviewers] = useState<any[]>([]);
  const [myInterviews, setMyInterviews] = useState<any[]>([]);
  const [showInterviewerModal, setShowInterviewerModal] = useState(false);
  const [requestingFor, setRequestingFor] = useState<string | null>(null);
  const [averageScore, setAverageScore] = useState<string>('--');
  const [chartData, setChartData] = useState<any[]>([]);
  const [areasForImprovement, setAreasForImprovement] = useState<string[]>([]);
  const [scheduledAt, setScheduledAt] = useState<string>('');

  const fetchData = useCallback(async () => {
    try {
      const [profileRes, interviewersRes, myRes, appsRes] = await Promise.all([
        authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/me`),
        authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/users/interviewers`),
        authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews/my`),
        authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/applications/mine`),
      ]);

      if (profileRes.ok) setUserProfile(await profileRes.json());
      if (interviewersRes.ok) setInterviewers(await interviewersRes.json());

      if (myRes.ok) {
        const interviewsData = await myRes.json();
        setMyInterviews(interviewsData);
        setChartData(computeMonthlyData(interviewsData));

        const completedIds = interviewsData
          .filter((i: any) => i.status === 'completed')
          .slice(0, 5)
          .map((i: any) => i._id);

        if (completedIds.length > 0) {
          const scores: number[] = [];
          for (const id of completedIds) {
            try {
              const reportRes = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/reports/${id}`);
              if (reportRes.ok) {
                const report = await reportRes.json();
                if (report?.scores?.overall !== undefined) scores.push(report.scores.overall);
              }
            } catch { /* silent */ }
          }
          if (scores.length > 0) {
            const normalize = (s: number) => s > 10 ? s : s * 10;
            const avg = Math.min(100, Math.round(scores.map(normalize).reduce((a, b) => a + b, 0) / scores.length));
            setAverageScore(`${avg}%`);
          }
        }
      }

      if (appsRes.ok) {
        const appsData = await appsRes.json();
        const missingCounts: Record<string, number> = {};
        appsData.forEach((app: any) => {
          (app.matchAnalysis?.missingSkills || []).forEach((skill: string) => {
            const s = skill.trim().toLowerCase();
            if (s) missingCounts[s] = (missingCounts[s] || 0) + 1;
          });
        });
        const topMissing = Object.entries(missingCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([skill]) => skill);
        setAreasForImprovement(topMissing);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleRequestInterview = async (interviewerId: string) => {
    try {
      setRequestingFor(interviewerId);
      const applicantId = localStorage.getItem('userMongoId');

      const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/interviews`, {
        method: 'POST',
        body: JSON.stringify({
          applicantId,
          interviewerId,
          scheduledAt: scheduledAt || null
        })
      });

      if (!response.ok) {
        toast.error('Failed to request interview');
        return;
      }

      const data = await response.json();
      setShowInterviewerModal(false);
      setScheduledAt('');
      toast.success(scheduledAt
        ? `Interview scheduled for ${new Date(scheduledAt).toLocaleString()}!`
        : 'Interview request sent!');
      navigate(`/interview/${data._id}`);
    } catch (error) {
      console.error('Error creating interview:', error);
      toast.error('Failed to send interview request');
    } finally {
      setRequestingFor(null);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-700 border-green-200';
      case 'ongoing': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'pending': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'cancelled': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const totalInterviews = myInterviews.length;
  const completedInterviews = myInterviews.filter(i => i.status === 'completed').length;
  const pendingInterviews = myInterviews.filter(i => i.status === 'pending').length;

  return (
    <DashboardLayout role="applicant">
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
                : "Here's an overview of your interview journey"}
            </p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <Button variant="outline" className="gap-2" asChild>
              <Link to="/jobs">
                <Briefcase className="h-4 w-4" />
                Browse Jobs
              </Link>
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => setShowInterviewerModal(true)}>
              <Plus className="h-4 w-4" />
              Request Interview
            </Button>
            <Button asChild className="gap-2">
              <Link to="/interview-room">
                <Bot className="h-4 w-4" />
                AI Mock Interview
              </Link>
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatsCard title="Total Interviews" value={totalInterviews} icon={Calendar} description="All time" />
          <StatsCard title="Completed" value={completedInterviews} icon={Video} />
          <StatsCard title="Pending" value={pendingInterviews} icon={FileText} description="Awaiting acceptance" />
          <StatsCard title="Average Score" value={averageScore} icon={TrendingUp} />
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Action Required: Invitations */}
          {myInterviews.some(i => i.status === 'pending' && i.invitedByInterviewer) && (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-6 shadow-card">
              <h2 className="mb-4 text-lg font-semibold text-primary flex items-center gap-2">
                <FileText className="h-5 w-5" /> Action Required: Invitations
              </h2>
              <div className="space-y-3">
                {myInterviews.filter(i => i.status === 'pending' && i.invitedByInterviewer).map(interview => (
                  <div key={interview._id} className="rounded-lg bg-card border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="font-medium">Interview with {interview.interviewerId?.name || 'Interviewer'}</p>
                      <p className="text-sm text-muted-foreground">{interview.interviewerId?.company || interview.interviewerId?.organization}</p>
                    </div>
                    <Button size="sm" asChild>
                      <Link to={`/interview/${interview._id}`}>
                        <Video className="h-4 w-4 mr-2" /> Join Interview
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Areas for Improvement */}
          {areasForImprovement.length > 0 && (
            <div className="rounded-xl border bg-card p-6 shadow-card">
              <h2 className="mb-4 text-lg font-semibold flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-yellow-600" />
                Areas for Improvement
              </h2>
              <p className="text-sm text-muted-foreground mb-4">
                Based on your recent applications, interviewers are frequently looking for these skills:
              </p>
              <div className="flex flex-wrap gap-2">
                {areasForImprovement.map(skill => (
                  <Badge key={skill} variant="secondary" className="capitalize text-sm py-1 px-3">
                    {skill}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Chart Section */}
        <div className="rounded-xl border bg-card p-6 shadow-card">
          <h2 className="mb-4 text-lg font-semibold">Interview Activity</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorInterviews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(220, 70%, 25%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(220, 70%, 25%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220, 13%, 90%)" />
                <XAxis dataKey="month" stroke="hsl(220, 10%, 45%)" fontSize={12} />
                <YAxis stroke="hsl(220, 10%, 45%)" fontSize={12} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: 'hsl(0, 0%, 100%)', border: '1px solid hsl(220, 13%, 90%)', borderRadius: '8px' }} />
                <Area type="monotone" dataKey="interviews" stroke="hsl(220, 70%, 25%)" strokeWidth={2} fillOpacity={1} fill="url(#colorInterviews)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* My Interviews History */}
        {myInterviews.length > 0 && (
          <div className="rounded-xl border bg-card p-6 shadow-card">
            <h2 className="mb-4 text-lg font-semibold flex items-center gap-2">
              <Clock className="h-5 w-5" />
              My Interviews
            </h2>
            <div className="space-y-3">
              {myInterviews.map((interview) => (
                <div key={interview._id} className="flex items-center justify-between rounded-lg border bg-muted/30 p-4">
                  <div className="space-y-1">
                    <p className="font-medium text-sm">
                      Interviewer: {interview.interviewerId?.name || 'Unknown'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {interview.interviewerId?.post} @ {interview.interviewerId?.organization}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(interview.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className={cn('text-xs capitalize', getStatusColor(interview.status))}>
                      {interview.status}
                    </Badge>
                    {interview.status === 'completed' && (
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/report/${interview._id}`}>
                          <FileText className="h-3 w-3 mr-1" />
                          View Report
                        </Link>
                      </Button>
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
          </div>
        )}
      </div>

      {/* Interviewer Selection Modal */}
      <Dialog open={showInterviewerModal} onOpenChange={setShowInterviewerModal}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Select an Interviewer</DialogTitle>
            <DialogDescription>
              Choose an available interviewer to request a session with.
            </DialogDescription>
          </DialogHeader>

          {/* Optional scheduling */}
          <div className="mt-2 mb-2 rounded-lg bg-muted/40 p-4 space-y-2">
            <label className="text-sm font-medium flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Schedule for a specific time (optional)
            </label>
            <input
              type="datetime-local"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              value={scheduledAt}
              onChange={e => setScheduledAt(e.target.value)}
              min={new Date().toISOString().slice(0, 16)}
            />
            <p className="text-xs text-muted-foreground">Leave empty for an immediate (unscheduled) request.</p>
          </div>

          {interviewers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <User className="mx-auto h-10 w-10 mb-2 opacity-40" />
              <p>No interviewers available at the moment.</p>
            </div>
          ) : (
            <div className="grid gap-3 mt-2">
              {interviewers.map((interviewer) => (
                <div
                  key={interviewer._id}
                  className="flex items-center justify-between rounded-xl border bg-muted/30 p-4 hover:bg-muted/60 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg shrink-0">
                      {interviewer.name?.[0]?.toUpperCase() || '?'}
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-semibold">{interviewer.name || 'Interviewer'}</p>
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <Building className="h-3 w-3" />
                        {interviewer.post && interviewer.organization
                          ? `${interviewer.post} @ ${interviewer.organization}`
                          : interviewer.email}
                      </p>
                      {interviewer.specialization && (
                        <p className="text-xs text-primary font-medium">{interviewer.specialization}</p>
                      )}
                      {interviewer.bio && (
                        <p className="text-xs text-muted-foreground mt-1 max-w-sm">{interviewer.bio}</p>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="gap-1 shrink-0"
                    disabled={requestingFor === interviewer._id}
                    onClick={() => handleRequestInterview(interviewer._id)}
                  >
                    {requestingFor === interviewer._id ? 'Sending...' : 'Request'}
                    <ChevronRight className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
