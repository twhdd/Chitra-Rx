import { FormIcon } from './FormIcon';

const line = (width: number) =>
  ({ stroke: 'currentColor', strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

const PLATE = (
  <>
    <path {...line(3.8)} d="M10 9V18C10 21.3333 12 23 16 23C20 23 22 21.3333 22 18V9M16 9V38" />
    <path stroke="currentColor" strokeWidth={4.25} d="M55 25C55 32.732 48.732 39 41 39C33.268 39 27 32.732 27 25C27 17.268 33.268 11 41 11C48.732 11 55 17.268 55 25Z" />
    <path {...line(3.6)} d="M36 22C38.6667 19.3333 41.6667 19 45 21" />
  </>
);

// The order reads left to right: pill then plate is "before food", plate then pill is "after food".
const LAYOUT = {
  before: { width: 114, plateX: 52, pillX: -1, arrow: 'M40 32H55M49 26L55 32L49 38' },
  after: { width: 114, plateX: -4, pillX: 73, arrow: 'M58 32H73M67 26L73 32L67 38' },
  any: { width: 64, plateX: 0, pillX: null, arrow: null },
};

/** `size` is the height; "before" and "after" are wider than they are tall. */
export function FoodIcon({ food, size = 48 }: { food: keyof typeof LAYOUT; size?: number }) {
  const { width, plateX, pillX, arrow } = LAYOUT[food];
  return (
    <svg className="glyph" width={(size * width) / 64} height={size} viewBox={`0 0 ${width} 64`} fill="none" aria-hidden="true">
      <g transform={`translate(${plateX} 8)`}>{PLATE}</g>
      {pillX !== null && (
        <g transform={`translate(${pillX} 11)`}>
          <FormIcon form="capsule" size={42} />
        </g>
      )}
      {arrow && <path {...line(4)} d={arrow} />}
    </svg>
  );
}
