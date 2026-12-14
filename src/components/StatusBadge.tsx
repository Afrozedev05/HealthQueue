import { STATUS_META, type QueueStatus } from '../constants/campConfig';

export function StatusBadge({
  status,
  size = 'sm',
}: {
  status: QueueStatus;
  size?: 'sm' | 'lg';
}) {
  const meta = STATUS_META[status];
  const sizeClass =
    size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold rounded-md border whitespace-nowrap shrink-0 ${meta.badgeClass} ${sizeClass}`}
    >
      <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap shrink-0">
      DEMO
    </span>
  );
}
