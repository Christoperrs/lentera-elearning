import { getInitials } from '@/lib/format';
import type { AvatarTone } from '@/lib/types';

export function AvatarBadge({
  name,
  tone = 'teal',
  size = 'md',
}: {
  name: string;
  tone?: AvatarTone | string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const safeTone = ['teal', 'amber', 'rust', 'blue'].includes(tone) ? tone : 'teal';
  return (
    <span className={`avatar avatar-${size} tone-${safeTone}`} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}
