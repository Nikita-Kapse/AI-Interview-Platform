import { Mail, Edit2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { User } from '@/data/mockData';

interface ProfileCardProps {
  user: User;
}

export function ProfileCard({ user }: ProfileCardProps) {
  return (
    <div className="rounded-xl border bg-card p-6 shadow-card">
      <div className="flex items-start gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground">
          {user.avatar}
        </div>
        <div className="flex-1 space-y-1">
          <h2 className="text-xl font-semibold">{user.name}</h2>
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Mail className="h-4 w-4" />
            {user.email}
          </div>
          <p className="text-sm capitalize text-muted-foreground">
            {user.role}
          </p>
        </div>
        <Button variant="outline" size="icon">
          <Edit2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
