import type { Rating } from '@/lib/safety';

const STYLE: Record<Rating, string> = {
  safe: 'bg-ok/15 text-ok border-ok/40',
  caution: 'bg-warn/15 text-warn border-warn/50',
  keep: 'bg-bad/10 text-bad border-bad/40',
};

export function RatingBadge({ rating }: { rating: Rating }) {
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${STYLE[rating]}`}>{rating}</span>;
}
