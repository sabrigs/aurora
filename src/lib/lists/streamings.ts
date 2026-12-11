// Streamings do usuário (tabela user_streamings; RLS garante que só o dono lê e altera).
import { currentUserId } from '../auth/session';
import { supabase } from '../supabase.js';

export interface StreamingRow {
  providerId: number;
  providerName: string;
  logoPath: string | null;
}

export async function getUserStreamings(): Promise<StreamingRow[]> {
  const { data, error } = await supabase
    .from('user_streamings')
    .select('provider_id, provider_name, logo_path')
    .order('created_at', { ascending: true });
  if (error) throw error;

  return (data ?? []).map((row: { provider_id: number; provider_name: string; logo_path: string | null }) => ({
    providerId: row.provider_id,
    providerName: row.provider_name,
    logoPath: row.logo_path,
  }));
}

export async function addStreaming(provider: { id: number; name: string; logoPath: string | null }) {
  const userId = await currentUserId();
  const { error } = await supabase.from('user_streamings').insert({
    user_id: userId,
    provider_id: provider.id,
    provider_name: provider.name,
    logo_path: provider.logoPath,
  });
  if (error) throw error;
}

export async function removeStreaming(providerId: number) {
  const { error } = await supabase.from('user_streamings').delete().eq('provider_id', providerId);
  if (error) throw error;
}

