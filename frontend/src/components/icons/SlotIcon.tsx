const LINE = { stroke: 'currentColor', strokeWidth: 4.25, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ART = {
  morning: (
    <path {...LINE} d="M8 42H56M17 42C17 38.0218 18.5804 34.2064 21.3934 31.3934C24.2064 28.5804 28.0218 27 32 27C35.9782 27 39.7936 28.5804 42.6066 31.3934C45.4196 34.2064 47 38.0218 47 42M32 10V16M13 20L17 24M51 20L47 24M17 51H47" />
  ),
  noon: (
    <>
      <path stroke="currentColor" strokeWidth={4.25} d="M45 32C45 39.1797 39.1797 45 32 45C24.8203 45 19 39.1797 19 32C19 24.8203 24.8203 19 32 19C39.1797 19 45 24.8203 45 32Z" />
      <path {...LINE} d="M32 7V12M32 52V57M7 32H12M52 32H57M14 14L18 18M46 46L50 50M14 50L18 46M46 18L50 14" />
    </>
  ),
  night: (
    <path fill="currentColor" d="M34 8C20 8 9 19 9 33C9 47 20 57 33 57C44 57 53 50 56 40C56.6667 38 56 37.3333 54 38C46 40 38 37 33 31C28 25 28 16 35 11C37 9 36.6667 8 34 8Z" />
  ),
};

export function SlotIcon({ slot, size = 48 }: { slot: keyof typeof ART; size?: number }) {
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {ART[slot]}
    </svg>
  );
}
