import { AlertTriangle } from 'lucide-react';

export function SafetyBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="note"
      className={`rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-100 ${
        compact ? 'px-3 py-2 text-xs' : 'p-3.5 text-sm'
      }`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="space-y-1">
          <p className="font-medium text-amber-200">Safety reminder</p>
          <p className="leading-snug text-amber-100/90">
            Get a doctor&apos;s clearance before training with a serious medical condition. Stop and get medical help for chest pain, fainting, or unusual breathlessness. AI answers are suggestions, not medical advice.
          </p>
        </div>
      </div>
    </div>
  );
}
