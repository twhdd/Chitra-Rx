import type { SlotKey } from '../../types'

interface SlotIconProps {
  slot: SlotKey
  size?: number
}

export function SlotIcon({ slot, size = 44 }: SlotIconProps) {
  if (slot === 'morning') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M11 29a11 11 0 0 1 22 0"
          fill="#FBBF24"
          stroke="#B45309"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <line x1="5" y1="29" x2="39" y2="29" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="22" y1="6" x2="22" y2="12" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="10.5" y1="12.5" x2="14.5" y2="16.5" stroke="#D97706" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="33.5" y1="12.5" x2="29.5" y2="16.5" stroke="#D97706" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="10" y1="35" x2="34" y2="35" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.45" />
      </svg>
    )
  }

  if (slot === 'noon') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="22" cy="22" r="9.5" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" />
        <line x1="22" y1="4.5" x2="22" y2="9" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="22" y1="35" x2="22" y2="39.5" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="4.5" y1="22" x2="9" y2="22" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="35" y1="22" x2="39.5" y2="22" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="9.6" y1="9.6" x2="12.8" y2="12.8" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="31.2" y1="31.2" x2="34.4" y2="34.4" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="34.4" y1="9.6" x2="31.2" y2="12.8" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="12.8" y1="31.2" x2="9.6" y2="34.4" stroke="#D97706" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M31 28.5A12.5 12.5 0 0 1 17 10a12.5 12.5 0 1 0 16.5 16.5c-.8.8-1.6 1.4-2.5 2Z"
        fill="#312E81"
        stroke="#1E1B4B"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="31.5" cy="12" r="2.2" fill="#4338CA" />
      <circle cx="36" cy="18.5" r="1.7" fill="#4338CA" />
    </svg>
  )
}
