import { Calendar, Clock, Building2, User, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Interview } from '@/data/mockData';
import { Link } from 'react-router-dom';

interface InterviewCardProps {
  interview: Interview;
  showActions?: boolean;
  variant?: 'upcoming' | 'past';
}

const statusStyles = {
  upcoming: 'bg-accent/10 text-accent border-accent/20',
  completed: 'bg-success/10 text-success border-success/20',
  pending: 'bg-warning/10 text-warning border-warning/20',
  cancelled: 'bg-destructive/10 text-destructive border-destructive/20',
};

const typeStyles = {
  technical: 'bg-primary/10 text-primary',
  behavioral: 'bg-accent/10 text-accent',
  mock: 'bg-muted text-muted-foreground',
};

export function InterviewCard({ interview, showActions = true, variant = 'upcoming' }: InterviewCardProps) {
  return (
    <div className="group rounded-xl border bg-card p-5 shadow-card transition-card hover-lift">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold">{interview.title}</h3>
            <Badge variant="outline" className={cn('text-xs', statusStyles[interview.status])}>
              {interview.status.charAt(0).toUpperCase() + interview.status.slice(1)}
            </Badge>
            <Badge className={cn('text-xs', typeStyles[interview.type])}>
              {interview.type.charAt(0).toUpperCase() + interview.type.slice(1)}
            </Badge>
          </div>
          
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4" />
              {interview.company}
            </span>
            <span className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4" />
              {new Date(interview.date).toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric', 
                year: 'numeric' 
              })}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" />
              {interview.time}
            </span>
          </div>

          <p className="text-sm font-medium text-foreground/80">{interview.position}</p>

          {interview.interviewer && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <User className="h-4 w-4" />
              Interviewer: {interview.interviewer}
            </div>
          )}

          {interview.applicant && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <User className="h-4 w-4" />
              Applicant: {interview.applicant}
            </div>
          )}
        </div>

        {showActions && variant === 'upcoming' && (
          <div className="flex flex-col gap-2">
            <Button asChild size="sm" className="gap-1.5">
              <Link to="/interview-room">
                <Video className="h-4 w-4" />
                Join
              </Link>
            </Button>
          </div>
        )}

        {showActions && variant === 'past' && interview.status === 'completed' && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/report/${interview.id}`}>
              View Report
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
