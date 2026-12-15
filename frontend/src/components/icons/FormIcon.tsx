import type { FormType } from '../../types'

interface FormIconProps {
  form: FormType
  size?: number
}

export function FormIcon({ form, size = 48 }: FormIconProps) {
  if (form === 'tablet') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Realistic beveled round tablet */}
        <circle cx="24" cy="25" r="16" fill="#CBD5E1" />
        <circle cx="24" cy="23" r="16" fill="#FFFFFF" stroke="#182531" strokeWidth="2.6" />
        <circle cx="24" cy="23" r="12" stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="2 2" />
        <line x1="12.5" y1="23" x2="35.5" y2="23" stroke="#182531" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    )
  }

  if (form === 'capsule') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g transform="rotate(-35 24 24)">
          <rect x="7" y="15" width="34" height="18" rx="9" fill="#FFFFFF" stroke="#182531" strokeWidth="2.6" />
          <path d="M24 15h8a9 9 0 0 1 0 18h-8V15Z" fill="#136F69" stroke="#182531" strokeWidth="2.6" />
          <line x1="14" y1="19.5" x2="20" y2="19.5" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>
    )
  }

  if (form === 'syrup') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <ellipse cx="16" cy="28" rx="10" ry="6" fill="#BAE6FD" stroke="#182531" strokeWidth="2.5" />
        <line x1="26" y1="28" x2="42" y2="26" stroke="#182531" strokeWidth="3.2" strokeLinecap="round" />
        <path
          d="M16 9c3.2 4.2 4.8 7 4.8 9.2a4.8 4.8 0 1 1-9.6 0C11.2 16 12.8 13.2 16 9Z"
          fill="#0284C7"
          stroke="#182531"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  if (form === 'injection') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g transform="rotate(-45 24 24)">
          <rect x="16" y="14" width="16" height="20" rx="2" fill="#F1F5F9" stroke="#182531" strokeWidth="2.4" />
          <line x1="24" y1="6" x2="24" y2="14" stroke="#182531" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="18" y1="6" x2="30" y2="6" stroke="#182531" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="24" y1="34" x2="24" y2="43" stroke="#182531" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="20" y1="20" x2="26" y2="20" stroke="#136F69" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="20" y1="26" x2="26" y2="26" stroke="#136F69" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </svg>
    )
  }

  if (form === 'drops') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M24 7c6.8 9.2 10.2 15.2 10.2 20.4a10.2 10.2 0 1 1-20.4 0C13.8 22.2 17.2 16.2 24 7Z"
          fill="#E0F2FE"
          stroke="#182531"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 29a4.8 4.8 0 0 0 4.8 4.8"
          stroke="#0284C7"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="17" y="7" width="14" height="6" rx="1.5" fill="#CBD5E1" stroke="#182531" strokeWidth="2.4" />
      <rect x="12" y="13" width="24" height="27" rx="4" fill="#FFFFFF" stroke="#182531" strokeWidth="2.6" />
      <line x1="24" y1="21" x2="24" y2="32" stroke="#136F69" strokeWidth="3" strokeLinecap="round" />
      <line x1="18.5" y1="26.5" x2="29.5" y2="26.5" stroke="#136F69" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
