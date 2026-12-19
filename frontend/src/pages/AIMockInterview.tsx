import { useState, useRef, useEffect, useCallback } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  Bot, Mic, MicOff, Upload, FileText, Loader2,
  CheckCircle2, Lightbulb, TrendingUp, Volume2, VolumeX
} from 'lucide-react';
import { authFetch } from '@/utils/authFetch';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────────
type Phase = 'setup' | 'interview' | 'report';
type TurnState = 'ai_speaking' | 'waiting_for_candidate' | 'candidate_speaking' | 'processing';

interface HistoryEntry {
  role: 'interviewer' | 'candidate';
  text: string;
}

interface MockReport {
  summary: string;
  scores: {
    communication: number;
    technicalKnowledge: number;
    confidence: number;
    problemSolving: number;
    overall: number;
  };
  strengths: string[];
  areasForImprovement: string[];
  recommendation: 'strong_yes' | 'yes' | 'maybe' | 'no';
  rationale: string;
}

const recConfig = {
  strong_yes: { label: 'Strong Hire', color: 'bg-green-100 text-green-700 border-green-300' },
  yes:        { label: 'Hire',        color: 'bg-blue-100 text-blue-700 border-blue-300' },
  maybe:      { label: 'Maybe',       color: 'bg-yellow-100 text-yellow-700 border-yellow-300' },
  no:         { label: 'Do Not Hire', color: 'bg-red-100 text-red-700 border-red-300' },
};

export default function AIMockInterview() {
  // Phase
  const [phase, setPhase] = useState<Phase>('setup');

  // Setup
  const [jdText, setJdText] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState('');
  const [resumeParsing, setResumeParsing] = useState(false);
  const [starting, setStarting] = useState(false);

  // Interview
  const [turnState, setTurnState] = useState<TurnState>('ai_speaking');
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [sessionContext, setSessionContext] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [questionCount, setQuestionCount] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  // Report
  const [report, setReport] = useState<MockReport | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  // Refs
  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HistoryEntry[]>([]);
  const liveTranscriptRef = useRef('');

  useEffect(() => { historyRef.current = history; }, [history]);
  useEffect(() => { liveTranscriptRef.current = liveTranscript; }, [liveTranscript]);

  // ─── TTS ────────────────────────────────────────────────────────────────────
  const speakText = useCallback((text: string, onEnd?: () => void) => {
    if (!('speechSynthesis' in window)) {
      toast.error('Your browser does not support text-to-speech. Please use Chrome.');
      onEnd?.();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.volume = isMuted ? 0 : 1;

    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v =>
      v.name.includes('Google US English') ||
      v.name.includes('Samantha') ||
      v.name.includes('Microsoft Aria') ||
      (v.lang === 'en-US' && !v.name.includes('('))
    );
    if (preferred) utterance.voice = preferred;

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
  }, [isMuted]);

  // ─── STR: Start listening ────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Speech recognition requires Chrome or Edge.');
      return;
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) final += t;
        else interim += t;
      }
      setLiveTranscript(interim || final);
    };

    recognition.onerror = (e: any) => {
      if (e.error === 'no-speech') return;
      console.error('STR error:', e.error);
    };

    recognitionRef.current = recognition;
    setTurnState('candidate_speaking');
    setLiveTranscript('');

    try { recognition.start(); }
    catch (e) { console.error('Could not start recognition:', e); }
  }, []);

  // ─── Stop listening & submit ─────────────────────────────────────────────────
  const stopListeningAndSubmit = useCallback(async () => {
    const capturedText = liveTranscriptRef.current.trim();

    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
      recognitionRef.current = null;
    }
    setLiveTranscript('');

    if (!capturedText || capturedText.length < 2) {
      toast.error("I didn't catch that. Please try again.");
      setTurnState('waiting_for_candidate');
      return;
    }

    setTurnState('processing');
    const currentHistory = historyRef.current;

    try {
      const response = await authFetch(
        `${import.meta.env.VITE_GATEWAY_URL}/api/mock/chat`,
        {
          method: 'POST',
          body: JSON.stringify({ answer: capturedText, history: currentHistory, sessionContext })
        }
      );

      if (!response.ok) {
        toast.error('Failed to get AI response. Please try again.');
        setTurnState('waiting_for_candidate');
        return;
      }

      const data = await response.json();
      const newHistory: HistoryEntry[] = [
        ...currentHistory,
        { role: 'candidate', text: capturedText },
        { role: 'interviewer', text: data.reply }
      ];
      setHistory(newHistory);

      if (data.isComplete) {
        setCurrentQuestion(data.reply);
        setTurnState('ai_speaking');
        speakText(data.reply, async () => {
          setGeneratingReport(true);
          setPhase('report');
          try {
            const reportRes = await authFetch(
              `${import.meta.env.VITE_GATEWAY_URL}/api/mock/report`,
              { method: 'POST', body: JSON.stringify({ history: newHistory, sessionContext }) }
            );
            if (reportRes.ok) setReport(await reportRes.json());
            else toast.error('Failed to generate report.');
          } finally {
            setGeneratingReport(false);
          }
        });
      } else {
        setCurrentQuestion(data.reply);
        setQuestionCount(q => q + 1);
        setTurnState('ai_speaking');
        speakText(data.reply, () => setTurnState('waiting_for_candidate'));
      }
    } catch {
      toast.error('Connection error. Please try again.');
      setTurnState('waiting_for_candidate');
    }
  }, [sessionContext, speakText]);

  // ─── Resume PDF upload ────────────────────────────────────────────────────────
  const handleResumeUpload = async (file: File) => {
    if (!file || file.type !== 'application/pdf') {
      toast.error('Please upload a PDF file.');
      return;
    }
    setResumeFile(file);
    setResumeParsing(true);
    try {
      const formData = new FormData();
      formData.append('resume', file);
      const response = await authFetch(
        `${import.meta.env.VITE_GATEWAY_URL}/api/mock/parse-pdf`,
        { method: 'POST', body: formData }
      );
      if (response.ok) {
        const data = await response.json();
        setResumeText(data.text);
        toast.success('Resume parsed successfully!');
      } else {
        const err = await response.json();
        toast.error(err.error || 'Failed to parse resume. You can still continue without it.');
        setResumeFile(null);
      }
    } catch {
      toast.error('Failed to upload resume. You can continue without it.');
      setResumeFile(null);
    } finally {
      setResumeParsing(false);
    }
  };

  // ─── Start interview ──────────────────────────────────────────────────────────
  const handleStart = async () => {
    if (jdText.trim().length < 20) {
      toast.error('Please enter a job description (at least 20 characters).');
      return;
    }
    setStarting(true);
    try {
      const response = await authFetch(
        `${import.meta.env.VITE_GATEWAY_URL}/api/mock/start`,
        { method: 'POST', body: JSON.stringify({ jdText, resumeText }) }
      );
      if (!response.ok) {
        const err = await response.json();
        toast.error(err.error || 'Failed to start interview.');
        return;
      }
      const data = await response.json();
      setSessionContext(data.sessionContext);
      setCurrentQuestion(data.firstQuestion);
      setHistory([{ role: 'interviewer', text: data.firstQuestion }]);
      setQuestionCount(1);
      setPhase('interview');
      setTurnState('ai_speaking');
      setTimeout(() => {
        speakText(data.firstQuestion, () => setTurnState('waiting_for_candidate'));
      }, 600);
    } catch {
      toast.error('Failed to start interview. Check your connection.');
    } finally {
      setStarting(false);
    }
  };

  // ─── Cleanup ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      window.speechSynthesis.cancel();
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch { /* ignore */ }
      }
    };
  }, []);

  // ─── SETUP phase ──────────────────────────────────────────────────────────────
  if (phase === 'setup') {
    return (
      <DashboardLayout role="applicant">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
              <Bot className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-2xl font-bold">AI Mock Interview</h1>
            <p className="text-muted-foreground">
              Practice with an AI interviewer that speaks and listens. No typing needed.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold">
              Job Description <span className="text-destructive">*</span>
            </label>
            <Textarea
              placeholder="Paste the full job description here — the AI will tailor all questions to this specific role..."
              value={jdText}
              onChange={e => setJdText(e.target.value)}
              rows={8}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">{jdText.length} characters</p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold">Resume (optional — PDF only)</label>
            <div
              className={cn(
                'border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors',
                resumeFile ? 'border-primary/50 bg-primary/5' : 'border-muted hover:border-primary/30'
              )}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleResumeUpload(file);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handleResumeUpload(f); }}
              />
              {resumeParsing ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">Parsing resume...</p>
                </div>
              ) : resumeFile ? (
                <div className="flex flex-col items-center gap-2">
                  <FileText className="h-6 w-6 text-primary" />
                  <p className="text-sm font-medium">{resumeFile.name}</p>
                  <p className="text-xs text-green-600">✓ Resume parsed successfully</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Upload className="h-6 w-6 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Drag & drop PDF or click to browse</p>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
            <p className="text-sm font-semibold">How it works:</p>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>1. The AI interviewer will <strong>speak</strong> each question aloud</li>
              <li>2. Press <strong>"Start Speaking"</strong> when it's your turn</li>
              <li>3. Answer naturally — the AI listens and transcribes you</li>
              <li>4. Press <strong>"Done Answering"</strong> to submit your answer</li>
              <li>5. After ~6 questions, a full performance report is generated</li>
            </ul>
            <p className="text-xs text-muted-foreground mt-2">
              ⚠️ Use <strong>Chrome or Edge</strong> for best voice support. Allow microphone access when prompted.
            </p>
          </div>

          <Button
            onClick={handleStart}
            disabled={jdText.trim().length < 20 || starting || resumeParsing}
            size="lg"
            className="w-full"
          >
            {starting ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Preparing Interview...</>
            ) : (
              <><Bot className="h-4 w-4 mr-2" /> Start AI Mock Interview</>
            )}
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  // ─── REPORT phase ─────────────────────────────────────────────────────────────
  if (phase === 'report') {
    if (generatingReport || !report) {
      return (
        <DashboardLayout role="applicant">
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <div className="text-center">
              <h2 className="text-xl font-semibold">Generating Your Report</h2>
              <p className="text-muted-foreground mt-1">Our AI is analyzing your performance...</p>
            </div>
          </div>
        </DashboardLayout>
      );
    }

    const getScoreColor = (s: number) => s >= 8 ? 'text-green-600' : s >= 6 ? 'text-blue-600' : s >= 4 ? 'text-yellow-600' : 'text-red-600';

    return (
      <DashboardLayout role="applicant">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">Mock Interview Report</h1>
            <Badge className={cn('border text-sm px-3 py-1', recConfig[report.recommendation]?.color)}>
              {recConfig[report.recommendation]?.label}
            </Badge>
          </div>

          <div className="rounded-lg border bg-card p-5 space-y-2">
            <h2 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide">Summary</h2>
            <p className="text-sm leading-relaxed">{report.summary}</p>
          </div>

          <div className="rounded-lg border bg-card p-5 space-y-4">
            <h2 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide">Scores</h2>
            {Object.entries(report.scores).map(([key, value]) => (
              <div key={key} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="capitalize font-medium">{key.replace(/([A-Z])/g, ' $1')}</span>
                  <span className={cn('font-bold', getScoreColor(value as number))}>{value as number}/10</span>
                </div>
                <Progress value={(value as number) * 10} className="h-2" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border bg-card p-5 space-y-3">
              <h2 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" /> Strengths
              </h2>
              <ul className="space-y-2">
                {report.strengths.map((s, i) => (
                  <li key={i} className="text-sm flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-green-500 shrink-0" />{s}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border bg-card p-5 space-y-3">
              <h2 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-yellow-600" /> Areas to Improve
              </h2>
              <ul className="space-y-2">
                {report.areasForImprovement.map((a, i) => (
                  <li key={i} className="text-sm flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-yellow-500 shrink-0" />{a}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-lg border bg-card p-5 space-y-2">
            <h2 className="font-semibold text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" /> Recommendation Rationale
            </h2>
            <p className="text-sm leading-relaxed">{report.rationale}</p>
          </div>

          <div className="flex gap-3">
            <Button
              onClick={() => {
                setPhase('setup'); setReport(null); setHistory([]);
                setCurrentQuestion(''); setQuestionCount(0); setLiveTranscript('');
              }}
              variant="outline" className="flex-1"
            >
              Practice Again
            </Button>
            <Button onClick={() => window.print()} className="flex-1">Print Report</Button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // ─── INTERVIEW phase ──────────────────────────────────────────────────────────
  return (
    <DashboardLayout role="applicant">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Bot className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-semibold">AI Mock Interview</h1>
              <p className="text-xs text-muted-foreground">Question {questionCount} of ~6</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost" size="sm"
              onClick={() => { setIsMuted(!isMuted); if (!isMuted) window.speechSynthesis.cancel(); }}
              title={isMuted ? 'Unmute AI' : 'Mute AI'}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </Button>
            <Progress value={(questionCount / 6) * 100} className="w-24 h-2" />
          </div>
        </div>

        {/* AI Question */}
        <div className="rounded-xl border bg-primary/5 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wide">Interviewer</span>
            {turnState === 'ai_speaking' && (
              <Badge variant="outline" className="text-xs gap-1 animate-pulse">
                <Volume2 className="h-3 w-3" /> Speaking...
              </Badge>
            )}
          </div>
          <p className="text-base leading-relaxed font-medium">{currentQuestion}</p>
        </div>

        {/* Turn UI */}
        <div className="rounded-xl border bg-card p-6 min-h-[160px] flex flex-col items-center justify-center space-y-4">
          {turnState === 'ai_speaking' && (
            <div className="text-center space-y-3">
              <div className="flex gap-1 justify-center">
                {[0,1,2,3,4].map(i => (
                  <div key={i} className="w-1.5 bg-primary rounded-full animate-bounce"
                    style={{ height: `${16 + Math.sin(i) * 8}px`, animationDelay: `${i * 0.1}s` }} />
                ))}
              </div>
              <p className="text-sm text-muted-foreground">AI is speaking the question...</p>
            </div>
          )}

          {turnState === 'waiting_for_candidate' && (
            <div className="text-center space-y-4 w-full">
              <p className="text-sm text-muted-foreground">Your turn. Press the button below and speak your answer clearly.</p>
              <Button size="lg" className="w-full h-14 text-base gap-3" onClick={startListening}>
                <Mic className="h-5 w-5" /> Start Speaking
              </Button>
            </div>
          )}

          {turnState === 'candidate_speaking' && (
            <div className="text-center space-y-4 w-full">
              <div className="flex gap-1 justify-center">
                {[0,1,2,3,4,5,6].map(i => (
                  <div key={i} className="w-1.5 bg-green-500 rounded-full animate-bounce"
                    style={{ height: `${12 + (i % 3) * 8}px`, animationDelay: `${i * 0.08}s` }} />
                ))}
              </div>
              {liveTranscript && (
                <div className="rounded-lg bg-muted/50 p-3 text-left w-full">
                  <p className="text-sm text-muted-foreground italic">"{liveTranscript}"</p>
                </div>
              )}
              <Button size="lg" variant="destructive" className="w-full h-14 text-base gap-3" onClick={stopListeningAndSubmit}>
                <MicOff className="h-5 w-5" /> Done Answering
              </Button>
              <p className="text-xs text-muted-foreground">Press "Done Answering" when finished speaking</p>
            </div>
          )}

          {turnState === 'processing' && (
            <div className="text-center space-y-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
              <p className="text-sm text-muted-foreground">Processing your answer...</p>
            </div>
          )}
        </div>

        {/* Conversation history */}
        {history.length > 1 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Conversation So Far</p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {history.slice(0, -1).map((entry, i) => (
                <div key={i} className={cn(
                  'rounded-lg px-3 py-2 text-sm',
                  entry.role === 'interviewer' ? 'bg-primary/5' : 'bg-muted ml-4'
                )}>
                  <span className="text-xs font-semibold text-muted-foreground mr-2">
                    {entry.role === 'interviewer' ? 'AI:' : 'You:'}
                  </span>
                  {entry.text}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
