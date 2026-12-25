import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-borderline bg-surface/60 p-6 text-center">
      <h3 className="font-heading text-lg font-bold tracking-wide text-slate-50">{title}</h3>
      <p className="mt-1 text-sm text-slate-300">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
