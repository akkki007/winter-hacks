/** The ClipCook mark: a pan seen from above, with a play button in it. */
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="32" height="32" rx="8" fill="var(--cc-clay)" />
      <circle cx="14" cy="17.5" r="7.25" fill="none" stroke="var(--cc-paper)" strokeWidth="2" />
      <path d="M19.4 12.1 25.2 6.3" stroke="var(--cc-paper)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M12.2 14.3v6.4l5.3-3.2z" fill="var(--cc-paper)" />
    </svg>
  );
}

export function Brand({ onClick }: { onClick?: () => void }) {
  const inner = (
    <>
      <BrandMark />
      <span className="brand-word">ClipCook</span>
    </>
  );

  return onClick ? (
    <button type="button" className="brand" onClick={onClick} aria-label="ClipCook, back to the start">
      {inner}
    </button>
  ) : (
    <a className="brand" href="#top" aria-label="ClipCook, back to top">
      {inner}
    </a>
  );
}
