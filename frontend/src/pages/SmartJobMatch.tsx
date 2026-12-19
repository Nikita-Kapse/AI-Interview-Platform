import { useState, useRef } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link } from 'react-router-dom';
import { Sparkles, Upload, CheckCircle, MapPin, Building, Briefcase } from 'lucide-react';
import { toast } from 'sonner';
import { getAuth } from 'firebase/auth';

export default function SmartJobMatch() {
  const [resumeText, setResumeText] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [inputTab, setInputTab] = useState<'text' | 'pdf'>('text');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleMatch = async () => {
    if (inputTab === 'text' && !resumeText.trim()) {
      toast.error('Please paste your resume text');
      return;
    }
    if (inputTab === 'pdf' && !resumeFile) {
      toast.error('Please upload your resume PDF');
      return;
    }

    setLoading(true);
    try {
      const auth = getAuth();
      const token = await auth.currentUser?.getIdToken();
      if (!token) { toast.error('Not authenticated'); return; }

      let response: Response;

      if (inputTab === 'pdf' && resumeFile) {
        const formData = new FormData();
        formData.append('resumePdf', resumeFile);
        response = await fetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs/match-resume`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
      } else {
        response = await fetch(`${import.meta.env.VITE_GATEWAY_URL}/api/jobs/match-resume`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ resumeText })
        });
      }

      if (!response.ok) {
        const err = await response.json();
        toast.error(err.error || 'Matching failed');
        return;
      }

      const data = await response.json();
      setMatches(data.matches || []);
      setHasSearched(true);

      if (!data.matches?.length) {
        toast.info(data.message || 'No matches found. Check back when more jobs are posted.');
      }
    } catch {
      toast.error('Failed to find matches. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getProgressClass = (score: number) => {
    if (score >= 80) return '[&>div]:bg-green-500';
    if (score >= 60) return '[&>div]:bg-yellow-500';
    return '[&>div]:bg-red-500';
  };

  return (
    <DashboardLayout role="applicant">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-primary" />
            Smart Job Match
          </h1>
          <p className="text-muted-foreground mt-1">
            Paste your resume and AI will find the best matching jobs from all open postings.
          </p>
        </div>

        {/* Resume Input */}
        <div className="rounded-xl border bg-card p-5 space-y-4">
          <h2 className="font-semibold">Your Resume</h2>

          <Tabs value={inputTab} onValueChange={(v) => setInputTab(v as 'text' | 'pdf')}>
            <TabsList>
              <TabsTrigger value="text">Paste Text</TabsTrigger>
              <TabsTrigger value="pdf">Upload PDF</TabsTrigger>
            </TabsList>

            <TabsContent value="text" className="mt-3">
              <Textarea
                placeholder="Paste your full resume here — skills, experience, education, projects..."
                value={resumeText}
                onChange={e => setResumeText(e.target.value)}
                rows={10}
                className="resize-none font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground mt-1">{resumeText.length} characters</p>
            </TabsContent>

            <TabsContent value="pdf" className="mt-3">
              <div
                className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                {resumeFile ? (
                  <div className="flex items-center justify-center gap-2 text-green-600">
                    <CheckCircle className="h-5 w-5" />
                    <span className="font-medium">{resumeFile.name}</span>
                  </div>
                ) : (
                  <>
                    <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Click to upload resume PDF (max 5MB)</p>
                  </>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={e => setResumeFile(e.target.files?.[0] || null)}
              />
            </TabsContent>
          </Tabs>

          <Button className="w-full gap-2" onClick={handleMatch} disabled={loading}>
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Finding best matches...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Find My Best Matches
              </>
            )}
          </Button>
        </div>

        {/* Results */}
        {hasSearched && (
          <div className="space-y-4">
            <h2 className="font-semibold text-lg">
              {matches.length > 0 ? `Top ${matches.length} matches for you` : 'No matches found'}
            </h2>

            {matches.map((match, idx) => (
              <div key={match.job._id} className="rounded-xl border bg-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0 text-sm">
                      #{idx + 1}
                    </div>
                    <div>
                      <h3 className="font-semibold">{match.job.title}</h3>
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <Building className="h-3 w-3" /> {match.job.company}
                      </p>
                    </div>
                  </div>
                  <span className={`text-xl font-bold shrink-0 ${getScoreColor(match.matchScore)}`}>
                    {match.matchScore}%
                  </span>
                </div>

                <Progress value={match.matchScore} className={`h-2 ${getProgressClass(match.matchScore)}`} />

                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="text-xs">
                    <MapPin className="h-3 w-3 mr-1" />{match.job.location}
                  </Badge>
                  <Badge variant="outline" className="text-xs capitalize">
                    <Briefcase className="h-3 w-3 mr-1" />{match.job.employmentType}
                  </Badge>
                </div>

                <p className="text-sm text-muted-foreground">{match.whyGoodFit}</p>

                {match.keyMatchedSkills?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {match.keyMatchedSkills.map((skill: string) => (
                      <Badge key={skill} variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                )}

                <Button size="sm" asChild>
                  <Link to="/jobs">View &amp; Apply on Job Board</Link>
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
