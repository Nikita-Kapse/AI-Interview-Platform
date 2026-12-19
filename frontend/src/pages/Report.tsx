import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  ChevronLeft,
  Download,
  User,
  Calendar,
  Briefcase,
  CheckCircle2,
  XCircle,
  Lightbulb,
  TrendingUp,
  Shield,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { authFetch } from '@/utils/authFetch';
import { toast } from 'sonner';

const recommendationConfig = {
  strong_yes: { label: 'Strong Hire', color: 'bg-green-100 text-green-700 border-green-300' },
  yes:        { label: 'Hire',        color: 'bg-blue-100 text-blue-700 border-blue-300' },
  maybe:      { label: 'Maybe',       color: 'bg-yellow-100 text-yellow-700 border-yellow-300' },
  no:         { label: 'Do Not Hire', color: 'bg-red-100 text-red-700 border-red-300' },
} as const;

export default function Report() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    if (!id) return;
    try {
      const response = await authFetch(`${import.meta.env.VITE_GATEWAY_URL}/api/reports/${id}`);

      if (response.ok) {
        const data = await response.json();
        setReport(data);
        setLoading(false);
        setPolling(false);
      } else if (response.status === 404) {
        setLoading(false);
        setPolling(true);
      } else {
        setError('Failed to load report');
        setLoading(false);
      }
    } catch {
      setError('Failed to connect to server');
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  useEffect(() => {
    if (!polling) return;
    const interval = setInterval(fetchReport, 5000);
    return () => clearInterval(interval);
  }, [polling, fetchReport]);

  const getScoreColor = (score: number) => {
    if (score >= 8) return 'text-green-600';
    if (score >= 6) return 'text-blue-600';
    if (score >= 4) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 8) return 'Excellent';
    if (score >= 6) return 'Good';
    if (score >= 4) return 'Average';
    return 'Needs Improvement';
  };

  const userRole = localStorage.getItem('userRole');

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (polling) {
    return (
      <div className="flex min-h-screen items-center justify-center flex-col gap-4 bg-background">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <div className="text-center space-y-2">
          <h2 className="text-xl font-semibold">Generating AI Report...</h2>
          <p className="text-muted-foreground text-sm max-w-sm">
            Our AI is analyzing the interview transcript. This usually takes 10–30 seconds.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4 gap-2"
            onClick={fetchReport}
          >
            <RefreshCw className="h-4 w-4" />
            Check Now
          </Button>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="flex min-h-screen items-center justify-center flex-col gap-4">
        <p className="text-muted-foreground">{error || 'Report not found.'}</p>
        <Button onClick={() => navigate(userRole === 'interviewer' ? '/interviewer' : '/applicant')}>
          Back to Dashboard
        </Button>
      </div>
    );
  }

  const recConfig = recommendationConfig[report.recommendation as keyof typeof recommendationConfig]
    || { label: report.recommendation, color: 'bg-gray-100 text-gray-700 border-gray-300' };

  const overallScorePercent = Math.round((report.scores.overall / 10) * 100);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-card/95 backdrop-blur">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="icon">
              <Link to={userRole === 'interviewer' ? '/interviewer' : '/applicant'}>
                <ChevronLeft className="h-5 w-5" />
              </Link>
            </Button>
            <Shield className="h-6 w-6 text-primary" />
            <span className="font-semibold">Interview Report</span>
          </div>
          <Button variant="outline" className="gap-2" onClick={() => window.print()}>
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </div>
      </header>

      <main className="container mx-auto max-w-4xl px-4 py-8">
        <div className="space-y-8">

          {/* Candidate Info Card */}
          <div className="rounded-2xl border bg-card p-6 shadow-card animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center gap-6">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-foreground shrink-0">
                {report.applicantId?.name?.split(' ').map((n: string) => n[0]).join('') || '?'}
              </div>
              <div className="flex-1 space-y-2">
                <h1 className="text-2xl font-bold">{report.applicantId?.name || 'Candidate'}</h1>
                <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                  {report.applicantId?.post && (
                    <span className="flex items-center gap-1.5">
                      <Briefcase className="h-4 w-4" />
                      {report.applicantId.post}
                      {report.applicantId?.organization && ` @ ${report.applicantId.organization}`}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    {new Date(report.generatedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Interviewed by: {report.interviewerId?.name || 'Interviewer'} · Based on {report.transcriptLength} transcript entries
                </p>
              </div>
              <div className="text-center sm:text-right shrink-0">
                <Badge variant="outline" className={cn('text-sm px-4 py-2 font-semibold border', recConfig.color)}>
                  {recConfig.label}
                </Badge>
              </div>
            </div>
          </div>

          {/* Overall Score */}
          <div className="rounded-2xl border bg-card p-6 shadow-card animate-fade-in" style={{ animationDelay: '0.1s' }}>
            <div className="flex items-center gap-2 mb-6">
              <TrendingUp className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">AI Assessment Scores</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {Object.entries(report.scores).map(([key, value]) => {
                const score = value as number;
                const label = key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
                return (
                  <div key={key} className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{label}</span>
                      <span className={cn('font-bold text-base', getScoreColor(score))}>
                        {score}/10
                      </span>
                    </div>
                    <Progress value={score * 10} className="h-2" />
                  </div>
                );
              })}
            </div>
            <div className="mt-6 text-center border-t pt-4">
              <span className={cn('text-5xl font-bold', getScoreColor(report.scores.overall))}>
                {report.scores.overall}
              </span>
              <span className="text-muted-foreground text-lg"> / 10</span>
              <p className="text-sm text-muted-foreground mt-1">
                Overall: <span className="font-medium">{getScoreLabel(report.scores.overall)}</span>
              </p>
            </div>
          </div>

          {/* Summary */}
          <div className="rounded-2xl border bg-card p-6 shadow-card animate-fade-in" style={{ animationDelay: '0.2s' }}>
            <div className="flex items-center gap-2 mb-4">
              <User className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">Summary</h2>
            </div>
            <p className="text-muted-foreground leading-relaxed">{report.summary}</p>
          </div>

          {/* Hiring Rationale */}
          <div className="rounded-2xl border bg-card p-6 shadow-card animate-fade-in" style={{ animationDelay: '0.25s' }}>
            <div className="flex items-center gap-2 mb-4">
              <Lightbulb className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">Hiring Recommendation</h2>
            </div>
            <div className="flex items-start gap-3">
              <Badge variant="outline" className={cn('text-sm px-3 py-1 shrink-0 border font-semibold', recConfig.color)}>
                {recConfig.label}
              </Badge>
              <p className="text-muted-foreground leading-relaxed">{report.rationale}</p>
            </div>
          </div>

          {/* Strengths & Areas for Improvement */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* Strengths */}
            <div className="rounded-2xl border bg-card p-6 shadow-card animate-fade-in" style={{ animationDelay: '0.3s' }}>
              <div className="flex items-center gap-2 mb-4">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                <h2 className="text-lg font-semibold">Strengths</h2>
              </div>
              <ul className="space-y-3">
                {report.strengths.map((strength: string, index: number) => (
                  <li key={index} className="flex items-start gap-3">
                    <CheckCircle2 className="h-4 w-4 mt-0.5 text-green-600 shrink-0" />
                    <span className="text-sm text-muted-foreground">{strength}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Areas for Improvement */}
            <div className="rounded-2xl border bg-card p-6 shadow-card animate-fade-in" style={{ animationDelay: '0.4s' }}>
              <div className="flex items-center gap-2 mb-4">
                <XCircle className="h-5 w-5 text-destructive" />
                <h2 className="text-lg font-semibold">Areas for Improvement</h2>
              </div>
              <ul className="space-y-3">
                {report.areasForImprovement.map((area: string, index: number) => (
                  <li key={index} className="flex items-start gap-3">
                    <XCircle className="h-4 w-4 mt-0.5 text-destructive shrink-0" />
                    <span className="text-sm text-muted-foreground">{area}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-center gap-4 pt-4">
            <Button asChild variant="outline" size="lg">
              <Link to={userRole === 'interviewer' ? '/interviewer' : '/applicant'}>
                Back to Dashboard
              </Link>
            </Button>
            <Button size="lg" className="gap-2" onClick={() => window.print()}>
              <Download className="h-4 w-4" />
              Download Full Report
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
