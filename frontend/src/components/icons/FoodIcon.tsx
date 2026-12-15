import type { FoodType } from '../../types'

interface FoodIconProps {
  food: FoodType
  size?: number
}

export function FoodIcon({ food, size = 64 }: FoodIconProps) {
  if (food === 'any') {
    return null
  }

  if (food === 'before') {
    return (
      <svg
        width={size}
        height={Math.round(size * 0.72)}
        viewBox="0 0 64 46"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Bold teal arrow pointing INTO the plate (before meal) */}
        <line x1="4" y1="23" x2="22" y2="23" stroke="#136F69" strokeWidth="4" strokeLinecap="round" />
        <polyline
          points="15,15 23,23 15,31"
          stroke="#136F69"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="40" cy="23" r="14" fill="#FFFFFF" stroke="#182531" strokeWidth="2.6" />
        <circle cx="40" cy="23" r="7.5" fill="#F1F5F9" stroke="#526170" strokeWidth="1.8" />
        {/* Fork */}
        <line x1="59" y1="11" x2="59" y2="35" stroke="#182531" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M56.5 11v7a2.5 2.5 0 0 0 5 0v-7" stroke="#182531" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  }

  // 'after': plate first, then bold arrow pointing AWAY (after meal)
  return (
    <svg
      width={size}
      height={Math.round(size * 0.72)}
      viewBox="0 0 64 46"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="19" cy="23" r="14" fill="#FFFFFF" stroke="#182531" strokeWidth="2.6" />
      <circle cx="19" cy="23" r="7.5" fill="#F1F5F9" stroke="#526170" strokeWidth="1.8" />
      <line x1="37" y1="11" x2="37" y2="35" stroke="#182531" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M34.5 11v7a2.5 2.5 0 0 0 5 0v-7" stroke="#182531" strokeWidth="2" strokeLinecap="round" />
      <line x1="43" y1="23" x2="59" y2="23" stroke="#136F69" strokeWidth="4" strokeLinecap="round" />
      <polyline
        points="52,15 60,23 52,31"
        stroke="#136F69"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
