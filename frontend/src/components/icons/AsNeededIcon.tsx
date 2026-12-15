interface AsNeededIconProps {
  size?: number
}

export function AsNeededIcon({ size = 56 }: AsNeededIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Person silhouette holding forehead */}
      <circle cx="24" cy="18" r="7.5" fill="#FDE68A" stroke="#1E293B" strokeWidth="2.4" />
      <path
        d="M12 44c0-7.2 5.4-12 12-12s12 4.8 12 12"
        fill="#E2E8F0"
        stroke="#1E293B"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Hand raised to head */}
      <path
        d="M14 36l4-13 5-2"
        stroke="#1E293B"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Discomfort lightning bolts */}
      <path
        d="M36 9l-3 5h4l-3 5"
        stroke="#D97706"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Pill badge */}
      <g transform="translate(36 28)">
        <rect x="0" y="4" width="16" height="9" rx="4.5" fill="#FFFFFF" stroke="#0D6E6E" strokeWidth="2.2" />
        <path d="M8 4h3.5a4.5 4.5 0 0 1 0 9H8V4Z" fill="#0D6E6E" />
      </g>
    </svg>
  )
}
