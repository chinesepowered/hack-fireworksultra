export function CapyMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <ellipse cx="8" cy="10" rx="4" ry="3.2" fill="#8E5C31" />
      <ellipse cx="24" cy="10" rx="4" ry="3.2" fill="#8E5C31" />
      <ellipse cx="16" cy="18" rx="13" ry="11" fill="#C08A5A" />
      <ellipse cx="16" cy="20" rx="7.5" ry="6" fill="#EFCFA6" />
      <ellipse cx="16" cy="17" rx="2.6" ry="1.9" fill="#54371F" />
      <circle cx="10.5" cy="14" r="1.5" fill="#31200F" />
      <circle cx="21.5" cy="14" r="1.5" fill="#31200F" />
      <circle cx="16" cy="5.5" r="3.6" fill="#F2A33C" />
      <path d="M16 2.5 q2.6 -2 4.4 -0.4 q-2.2 1.7 -4.4 0.4" fill="#6FA85C" />
    </svg>
  );
}
