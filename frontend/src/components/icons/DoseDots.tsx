const WHOLE: Record<number, string[]> = {
  1: ['M32 41.5C37.2467 41.5 41.5 37.2467 41.5 32C41.5 26.7533 37.2467 22.5 32 22.5C26.7533 22.5 22.5 26.7533 22.5 32C22.5 37.2467 26.7533 41.5 32 41.5Z'],
  2: [
    'M18 41.5C23.2467 41.5 27.5 37.2467 27.5 32C27.5 26.7533 23.2467 22.5 18 22.5C12.7533 22.5 8.5 26.7533 8.5 32C8.5 37.2467 12.7533 41.5 18 41.5Z',
    'M46 41.5C51.2467 41.5 55.5 37.2467 55.5 32C55.5 26.7533 51.2467 22.5 46 22.5C40.7533 22.5 36.5 26.7533 36.5 32C36.5 37.2467 40.7533 41.5 46 41.5Z',
  ],
  3: [
    'M32 26.5C37.2467 26.5 41.5 22.2467 41.5 17C41.5 11.7533 37.2467 7.5 32 7.5C26.7533 7.5 22.5 11.7533 22.5 17C22.5 22.2467 26.7533 26.5 32 26.5Z',
    'M17 53.5C22.2467 53.5 26.5 49.2467 26.5 44C26.5 38.7533 22.2467 34.5 17 34.5C11.7533 34.5 7.5 38.7533 7.5 44C7.5 49.2467 11.7533 53.5 17 53.5Z',
    'M47 53.5C52.2467 53.5 56.5 49.2467 56.5 44C56.5 38.7533 52.2467 34.5 47 34.5C41.7533 34.5 37.5 38.7533 37.5 44C37.5 49.2467 41.7533 53.5 47 53.5Z',
  ],
  4: [
    'M19 28.5C24.2467 28.5 28.5 24.2467 28.5 19C28.5 13.7533 24.2467 9.5 19 9.5C13.7533 9.5 9.5 13.7533 9.5 19C9.5 24.2467 13.7533 28.5 19 28.5Z',
    'M45 28.5C50.2467 28.5 54.5 24.2467 54.5 19C54.5 13.7533 50.2467 9.5 45 9.5C39.7533 9.5 35.5 13.7533 35.5 19C35.5 24.2467 39.7533 28.5 45 28.5Z',
    'M19 54.5C24.2467 54.5 28.5 50.2467 28.5 45C28.5 39.7533 24.2467 35.5 19 35.5C13.7533 35.5 9.5 39.7533 9.5 45C9.5 50.2467 13.7533 54.5 19 54.5Z',
    'M45 54.5C50.2467 54.5 54.5 50.2467 54.5 45C54.5 39.7533 50.2467 35.5 45 35.5C39.7533 35.5 35.5 39.7533 35.5 45C35.5 50.2467 39.7533 54.5 45 54.5Z',
  ],
};

const HALF = (
  <>
    <path stroke="currentColor" strokeWidth={6} d="M52 32C52 43.0457 43.0457 52 32 52C20.9543 52 12 43.0457 12 32C12 20.9543 20.9543 12 32 12C43.0457 12 52 20.9543 52 32Z" />
    <path fill="currentColor" d="M32 12C26.6957 12 21.6086 14.1071 17.8579 17.8579C14.1071 21.6086 12 26.6957 12 32C12 37.3043 14.1071 42.3914 17.8579 46.1421C21.6086 49.8929 26.6957 52 32 52V12Z" />
  </>
);

/** Zero draws nothing. `size` is the height; a mixed dose such as 1.5 is wider than it is tall. */
export function DoseDots({ dose, size = 48 }: { dose: number; size?: number }) {
  if (dose === 0) return null;

  // A dose we cannot draw must never look like a smaller or larger one, so show a warning mark.
  if (!(dose > 0 && dose <= 4 && Number.isInteger(dose * 2))) {
    return (
      <svg className="glyph" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M28 8H36L34 42H30ZM32 48a5 5 0 1 1 0 10a5 5 0 1 1 0-10Z" fill="currentColor" />
      </svg>
    );
  }

  const whole = Math.floor(dose);
  const hasHalf = dose !== whole;
  const isMixed = hasHalf && whole > 0;
  const width = isMixed ? 96 : 64;

  return (
    <svg className="glyph" width={(size * width) / 64} height={size} viewBox={`0 0 ${width} 64`} fill="none" aria-hidden="true">
      {WHOLE[whole]?.map((d) => <path key={d} d={d} fill="currentColor" />)}
      {/* The half is shrunk to about dot size, alone or mixed, so it never looks like more than one. */}
      {hasHalf && <g transform={`translate(${isMixed ? 64 : 16} 16) scale(0.5)`}>{HALF}</g>}
    </svg>
  );
}
