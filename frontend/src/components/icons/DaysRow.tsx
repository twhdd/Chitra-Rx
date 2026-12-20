const MAX_DOTS = 14;
// The strip of the 64x64 artwork that holds the dots and the bar; cropping it makes them readable.
const VIEW = { x: 5, y: 26, width: 54, height: 12 };
/** `size` is the width. One dot per day, left-aligned so courses can be compared. Above 14 days, a thin
 *  bar with an arrow tip: "goes on longer". It looks the same for 15 days and 90. */
export function DaysRow({ days, size = 216 }: { days: number | null; size?: number }) {
  if (days === null || !Number.isInteger(days) || days < 1) return null;

  return (
    <svg className="glyph"
      width={size}
      height={(size * VIEW.height) / VIEW.width}
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
      aria-hidden="true"
    >
      {days > MAX_DOTS ? (
        <>
          {/* As thick as one dot (2.9), ending before the arrow tip. */}
          <rect x={5.07} y={30.55} width={48.23} height={2.9} rx={1.45} fill="currentColor" />
          <path d="M55.3 29.5L58.3 32L55.3 34.5" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        Array.from({ length: days }, (_, i) => (
          <circle key={i} cx={6.52 + i * 3.92} cy={32} r={1.45} fill="currentColor" />
        ))
      )}
    </svg>
  );
}
