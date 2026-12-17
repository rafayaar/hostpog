export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="33" cy="30" r="27" fill="#E8590C" />
      <path d="M13.5 45Q12 54 5 60Q17 60.5 27 54Z" fill="#E8590C" />
      <circle cx="33" cy="30" r="12" fill="none" stroke="#fff" strokeWidth="4.5" />
      <circle cx="33" cy="30" r="4.75" fill="#fff" />
    </svg>
  );
}
