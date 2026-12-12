import { createAdminClient } from '@/lib/supabase/admin';
import type { PackId } from '@/lib/pricing';

export async function getOwnedPacks(userId: string): Promise<PackId[]> {
  const admin = createAdminClient();
  const { data, error } = await admin.from('purchases').select('pack')
    .eq('user_id', userId).eq('status', 'paid');
  // payments.sql creates the purchases table; until it is run, treat as owning nothing.
  if (error) {
    console.warn(`getOwnedPacks: purchases unavailable (${error.message}); treating as no packs.`);
    return [];
  }
  return [...new Set((data ?? []).map((r) => r.pack as PackId))];
}

/** Notes and flashcards: free units, or the Full pack. */
export const canStudy = (owned: PackId[], unitIsFree: boolean) => unitIsFree || owned.includes('full');
/** Tests: free units, or either pack. */
export const canTest = (owned: PackId[], unitIsFree: boolean) => unitIsFree || owned.length > 0;
