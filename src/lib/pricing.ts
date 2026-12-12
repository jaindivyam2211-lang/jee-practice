// Prices are in paise (100 paise = 1 rupee). Change prices here only.
export const PACKS = {
  pyq: { name: 'PYQ pack', paise: 20000 },
  full: { name: 'Full pack', paise: 50000 },
} as const;
export type PackId = keyof typeof PACKS;

export const isPack = (v: unknown): v is PackId => v === 'pyq' || v === 'full';

/** Someone who owns the PYQ pack pays only the difference for the Full pack. */
export function priceFor(pack: PackId, owned: PackId[]): number {
  if (pack === 'full' && owned.includes('pyq')) return PACKS.full.paise - PACKS.pyq.paise;
  return PACKS[pack].paise;
}

export const rupees = (paise: number) => `₹${paise / 100}`;
