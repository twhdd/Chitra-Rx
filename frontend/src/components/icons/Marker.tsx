import { MARKER_HEX, type MarkerColour, type MarkerShape } from '../../types'

interface MarkerProps {
  shape: MarkerShape
  colour: MarkerColour
  size?: number
}

export function Marker({ shape, colour, size = 36 }: MarkerProps) {
  const fill = MARKER_HEX[colour]
  // Yellow needs a crisp dark outline so it remains distinct in B&W print and on white cards.
  const stroke = colour === 'yellow' ? '#111111' : fill
  const strokeWidth = colour === 'yellow' ? 2.2 : 1.5

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {shape === 'circle' && (
        <circle
          cx="18"
          cy="18"
          r="14"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      )}
      {shape === 'square' && (
        <rect
          x="5"
          y="5"
          width="26"
          height="26"
          rx="4"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      )}
      {shape === 'triangle' && (
        <polygon
          points="18,4 32,30 4,30"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {shape === 'star' && (
        <polygon
          points="18,3 22.4,12.2 32.5,13.6 25.2,20.7 27,30.8 18,26 9,30.8 10.8,20.7 3.5,13.6 13.6,12.2"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {shape === 'diamond' && (
        <polygon
          points="18,3 33,18 18,33 3,18"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}
