export function StatusPill({
  label,
  tone = 'muted',
}: {
  label: string;
  tone?: 'teal' | 'amber' | 'rust' | 'blue' | 'dark' | 'muted';
}) {
  return <span className={`pill pill-${tone}`}>{label}</span>;
}
