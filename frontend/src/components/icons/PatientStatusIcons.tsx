export function PatientSpinnerIcon({ size = 56 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="patient-spin"
    >
      <circle cx="24" cy="24" r="18" stroke="#D8E0E7" strokeWidth="5" />
      <path
        d="M24 6a18 18 0 0 1 18 18"
        stroke="#136F69"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function PatientErrorIcon({ size = 72 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <polygon
        points="32,8 58,54 6,54"
        fill="#FEF3C7"
        stroke="#B45309"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <line x1="32" y1="24" x2="32" y2="39" stroke="#B45309" strokeWidth="4.2" strokeLinecap="round" />
      <circle cx="32" cy="46.5" r="2.6" fill="#B45309" />
    </svg>
  )
}

export function PatientSoundWaveIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <polygon
        points="6,14 13,14 21,7 21,29 13,22 6,22"
        fill="#136F69"
        stroke="#136F69"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M25.5 13a7.5 7.5 0 0 1 0 10"
        stroke="#136F69"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M29.5 9.5a12.5 12.5 0 0 1 0 17"
        stroke="#136F69"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function PatientAudioUnavailableIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <polygon
        points="6,14 13,14 21,7 21,29 13,22 6,22"
        fill="#94A3B8"
        stroke="#64748B"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <line x1="25" y1="13" x2="32" y2="23" stroke="#B91C1C" strokeWidth="2.6" strokeLinecap="round" />
      <line x1="32" y1="13" x2="25" y2="23" stroke="#B91C1C" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}
