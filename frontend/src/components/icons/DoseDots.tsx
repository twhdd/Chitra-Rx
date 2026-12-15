interface DoseDotsProps {
  count: number
  size?: number
}

export function DoseDots({ count, size = 24 }: DoseDotsProps) {
  if (count <= 0) {
    // Distinct zero-dose horizontal bar (differs from active slots by shape, not colour alone)
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <line x1="5" y1="12" x2="19" y2="12" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
      </svg>
    )
  }

  const whole = Math.floor(count)
  const hasHalf = count - whole >= 0.49
  const items: Array<'full' | 'half'> = []

  for (let i = 0; i < whole; i += 1) {
    items.push('full')
  }
  if (hasHalf) {
    items.push('half')
  }

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
      }}
    >
      {items.map((kind, idx) => (
        <svg
          key={idx}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {kind === 'full' ? (
            <circle
              cx="12"
              cy="12"
              r="9.5"
              fill="#182531"
              stroke="#182531"
              strokeWidth="2"
            />
          ) : (
            <>
              <circle
                cx="12"
                cy="12"
                r="9.5"
                fill="#FFFFFF"
                stroke="#182531"
                strokeWidth="2.4"
              />
              <path d="M12 2.5a9.5 9.5 0 0 0 0 19V2.5Z" fill="#182531" />
            </>
          )}
        </svg>
      ))}
    </div>
  )
}
