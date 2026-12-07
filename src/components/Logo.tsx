/** Logo officiel BrodIA : la machine à coudre noir et or, sur pastille ivoire. */
export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 overflow-hidden rounded-xl bg-[#fbf8f2] ring-1 ring-[oklch(0.79_0.135_78/0.55)] shadow-[0_6px_18px_-8px_rgba(0,0,0,0.6)] ${className}`}>
      <img src="/logo-machine.webp" alt="" width={256} height={256} className="h-full w-full object-contain" />
    </span>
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

/** Logo complet (machine + écriture), pour les grandes surfaces. */
export function LogoComplet({ className = "" }: { className?: string }) {
  return (
    <span className={`block overflow-hidden rounded-3xl bg-[#fbf8f2] ring-1 ring-[oklch(0.79_0.135_78/0.5)] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)] ${className}`}>
      <img src="/logo-brodai.webp" alt="BrodIA" width={720} height={640} className="h-full w-full object-contain" />
    </span>
  );
}
