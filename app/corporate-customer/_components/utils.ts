export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral' | 'accent';
export const cn = (...values: (string | undefined | false)[]) => values.filter(Boolean).join(' ');
