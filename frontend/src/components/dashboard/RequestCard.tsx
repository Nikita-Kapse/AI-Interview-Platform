import { Calendar, User, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InterviewRequest } from '@/data/mockData';

interface RequestCardProps {
  request: InterviewRequest;
  onAccept?: (id: string) => void;
  onReject?: (id: string) => void;
}

export function RequestCard({ request, onAccept, onReject }: RequestCardProps) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-card transition-card hover-lift">
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {request.applicantName.split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <h3 className="font-semibold">{request.applicantName}</h3>
                <p className="text-sm text-muted-foreground">{request.position}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Calendar className="h-4 w-4" />
            {new Date(request.requestedDate).toLocaleDateString('en-US', { 
              month: 'short', 
              day: 'numeric', 
              year: 'numeric' 
            })}
          </span>
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-3">
          <MessageSquare className="h-4 w-4 mt-0.5 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{request.message}</p>
        </div>

        <div className="flex gap-2">
          <Button 
            variant="success" 
            size="sm" 
            className="flex-1"
            onClick={() => onAccept?.(request.id)}
          >
            Accept
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            className="flex-1"
            onClick={() => onReject?.(request.id)}
          >
            Reject
          </Button>
        </div>
      </div>
    </div>
  );
}
