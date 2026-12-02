/** Logo BrodIA : une aiguille et une piqûre dorée. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="13" fill="url(#bg)" />
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2cf7a" /><stop offset="1" stopColor="#c98f2c" />
        </linearGradient>
      </defs>
      <path d="M10 37 L36 11" stroke="#171a33" strokeWidth="3.2" strokeLinecap="round" />
      <ellipse cx="34.6" cy="12.4" rx="1.5" ry="3.2" transform="rotate(45 34.6 12.4)" fill="none" stroke="#171a33" strokeWidth="1.8" />
      <path d="M9 19c4 0 4 4 8 4s4-4 8-4" stroke="#171a33" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="2.6 2.6" fill="none" />
      <path d="M23 31c4 0 4 4 8 4s4-4 8-4" stroke="#171a33" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="2.6 2.6" fill="none" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <span className="font-display text-2xl font-bold tracking-tight">Brod<span className="gold-text">IA</span></span>
    </div>
  );
}
