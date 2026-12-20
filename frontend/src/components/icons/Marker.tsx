// Fixed pairs from docs/plans/00_start_here.md: the pharmacist's stickers and the voice clips use the same ones.
const SHAPES = {
  circle: 'M32 6a26 26 0 1 1 0 52a26 26 0 1 1 0-52Z',
  square: 'M10 10H54V54H10Z',
  triangle: 'M32 7L59 55H5Z',
  star: 'M32 5L39.6 23.5L59.6 25L44.4 38L49 57.5L32 47L15 57.5L19.6 38L4.4 25L24.4 23.5Z',
  // Taller than wide, so it never reads as a turned square.
  diamond: 'M32 3L52 32L32 61L12 32Z',
};

const COLOURS: Record<string, string> = {
  blue: '#1F6FEB',
  orange: '#E8710A',
  black: '#111111',
  yellow: '#F5C400',
  pink: '#D63384',
};

type MarkerProps = {
  shape: keyof typeof SHAPES;
  /** A plan colour name ("blue") or any CSS colour. */
  colour: string;
  size?: number;
};

export function Marker({ shape, colour, size = 48 }: MarkerProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path
        d={SHAPES[shape]}
        fill={COLOURS[colour] ?? colour}
        stroke={COLOURS.black}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
