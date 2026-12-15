interface DaysRowProps {
  days: number | null
}

export function DaysRow({ days }: DaysRowProps) {
  if (days === null || days <= 0) {
    return null
  }

  if (days <= 14) {
    return (
      <svg
        width="100%"
        height="20"
        viewBox={`0 0 ${days * 22} 20`}
        preserveAspectRatio="xMinYMid meet"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ maxWidth: days * 22 }}
      >
        {Array.from({ length: days }, (_, idx) => (
          <circle
            key={idx}
            cx={idx * 22 + 10}
            cy="10"
            r="7"
            fill="#136F69"
          />
        ))}
      </svg>
    )
  }

  // Above 14 days: bold static multi-segment course bar (no invented elapsed progress)
  return (
    <svg
      width="100%"
      height="16"
      viewBox="0 0 240 16"
      preserveAspectRatio="none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="0" y="2" width="56" height="12" rx="6" fill="#136F69" />
      <rect x="61" y="2" width="56" height="12" rx="6" fill="#136F69" />
      <rect x="122" y="2" width="56" height="12" rx="6" fill="#136F69" />
      <rect x="183" y="2" width="57" height="12" rx="6" fill="#136F69" />
    </svg>
  )
}
