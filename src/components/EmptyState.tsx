import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-800 bg-stone-900/70 p-6 text-center">
      <h3 className="font-heading text-lg font-bold tracking-wide text-stone-50">{title}</h3>
      <p className="mt-1 text-sm text-stone-300">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
