import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Shield, Lock, Brain, Video, CheckCircle2, ArrowRight, Users, FileText } from 'lucide-react';

const features = [
  {
    icon: Lock,
    title: 'Secure Encrypted Interviews',
    description: 'End-to-end encryption ensures your interviews remain private and secure. All data is protected with military-grade security.',
  },
  {
    icon: Brain,
    title: 'AI Interview Reports',
    description: 'Get comprehensive AI-generated reports with insights on candidate performance, strengths, and areas for improvement.',
  },
  {
    icon: Video,
    title: 'Mock AI Interview',
    description: 'Practice with our AI interviewer to prepare for real interviews. Get instant feedback and improve your skills.',
  },
];

const benefits = [
  'Real-time transcription',
  'Secure video calls',
  'AI-powered analysis',
  'Detailed scoring',
  'Easy scheduling',
  'PDF reports',
];

export default function Landing() {
  return (
    <div className="min-h-screen gradient-hero">
      {/* Header */}
      <header className="border-b bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2">
            <Shield className="h-8 w-8 text-primary" />
            <span className="text-xl font-bold">SecureAI Interview</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6">
            <a href="#features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              How it Works
            </a>
            <Link to="/login">
              <Button variant="outline" size="sm">Login</Button>
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20 lg:py-32">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border bg-card px-4 py-1.5 text-sm shadow-sm animate-fade-in">
            <Lock className="h-4 w-4 text-primary" />
            <span>Secure & AI-Powered</span>
          </div>
          <h1 className="mb-6 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl animate-fade-in-up" style={{ animationDelay: '0.1s' }}>
            Transform Your{' '}
            <span className="text-primary">Interview Process</span>
          </h1>
          <p className="mx-auto mb-10 max-w-2xl text-lg text-muted-foreground animate-fade-in-up" style={{ animationDelay: '0.2s' }}>
            Conduct secure, AI-enhanced interviews with real-time transcription, automated reports, and intelligent candidate assessments.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in-up" style={{ animationDelay: '0.3s' }}>
            <Button asChild variant="hero" size="xl">
              <Link to="/login?role=applicant">
                <Users className="h-5 w-5" />
                Login as Applicant
              </Link>
            </Button>
            <Button asChild variant="hero-outline" size="xl">
              <Link to="/login?role=interviewer">
                <FileText className="h-5 w-5" />
                Login as Interviewer
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="container mx-auto px-4 py-20">
        <div className="mb-12 text-center">
          <h2 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Powerful Features
          </h2>
          <p className="mx-auto max-w-2xl text-muted-foreground">
            Everything you need for modern, secure, and intelligent interviews
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {features.map((feature, index) => (
            <div
              key={feature.title}
              className="group rounded-2xl border bg-card p-8 shadow-card transition-card hover-lift animate-fade-in-up"
              style={{ animationDelay: `${0.1 * index}s` }}
            >
              <div className="mb-6 inline-flex rounded-xl bg-primary/10 p-4">
                <feature.icon className="h-8 w-8 text-primary" />
              </div>
              <h3 className="mb-3 text-xl font-semibold">{feature.title}</h3>
              <p className="text-muted-foreground">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits Section */}
      <section id="how-it-works" className="border-y bg-card py-20">
        <div className="container mx-auto px-4">
          <div className="grid gap-12 lg:grid-cols-2 items-center">
            <div>
              <h2 className="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">
                Why Choose SecureAI Interview?
              </h2>
              <p className="mb-8 text-lg text-muted-foreground">
                Our platform combines cutting-edge AI technology with enterprise-grade security to deliver the best interview experience.
              </p>
              <div className="grid grid-cols-2 gap-4">
                {benefits.map((benefit) => (
                  <div key={benefit} className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
                    <span className="text-sm font-medium">{benefit}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative">
              <div className="rounded-2xl border bg-background p-6 shadow-xl">
                <div className="mb-4 flex items-center gap-3">
                  <div className="h-3 w-3 rounded-full bg-destructive" />
                  <div className="h-3 w-3 rounded-full bg-warning" />
                  <div className="h-3 w-3 rounded-full bg-success" />
                </div>
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-lg bg-muted p-4">
                    <Video className="h-8 w-8 text-primary" />
                    <div>
                      <p className="font-medium">Interview in Progress</p>
                      <p className="text-sm text-muted-foreground">Encrypted • Recording</p>
                    </div>
                  </div>
                  <div className="h-40 rounded-lg bg-gradient-to-br from-primary/5 to-accent/5 flex items-center justify-center">
                    <div className="text-center">
                      <Brain className="h-12 w-12 text-primary mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">AI analyzing responses...</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 py-20">
        <div className="rounded-3xl gradient-primary p-12 text-center text-primary-foreground">
          <h2 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Ready to Get Started?
          </h2>
          <p className="mx-auto mb-8 max-w-xl opacity-90">
            Join thousands of companies and candidates using SecureAI Interview Platform.
          </p>
          <Button asChild size="xl" className="bg-card text-primary hover:bg-card/90">
            <Link to="/login">
              Get Started
              <ArrowRight className="h-5 w-5" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-card py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p>© 2024 SecureAI Interview Platform. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
