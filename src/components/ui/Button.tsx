import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'primary' | 'plain' | 'quiet' | 'danger';
  icon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
};
const TONES = {
  primary: 'bg-star text-void font-semibold enabled:hover:bg-[#ffdb96] disabled:bg-transparent disabled:font-normal disabled:text-soft/70 disabled:ring-1 disabled:ring-line',
  plain: 'bg-raised text-paper enabled:hover:bg-raised-2 disabled:bg-transparent disabled:text-soft/70 disabled:ring-1 disabled:ring-line',
  quiet: 'text-paper hover:bg-raised disabled:text-soft/60',
  danger: 'bg-raised text-hot hover:bg-hot hover:text-void',
};

export function Button({ tone = 'plain', icon, className = '', children, ...rest }: Props) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:active:scale-100 ${TONES[tone]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function IconButton({
  label, pressed, className = '', children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`grid size-11 shrink-0 place-items-center rounded-xl transition-colors duration-150 active:scale-95 ${
        pressed ? 'bg-raised-2 text-star' : 'text-paper hover:bg-raised'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
