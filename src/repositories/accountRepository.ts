import { supabase } from '../services/supabase';
import type { Account, Profile } from '../models/types';

export async function readAccount(userId: string): Promise<Account> {
  const { data: profile, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error) throw error;
  const typed = profile as Profile;
  const table = typed.role === 'RESTAURANT' ? 'restaurant_profiles' : 'courier_profiles';
  const { data: detail, error: detailError } = await supabase.from(table).select('*').eq('user_id', userId).single();
  if (detailError) throw detailError;
  return { profile: typed, restaurant: typed.role === 'RESTAURANT' ? detail : null, courier: typed.role === 'COURIER' ? detail : null };
}
