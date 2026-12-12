// Prévia de um convite, lida no servidor (a página /join/[code] a usa nas tags da prévia do link e no cartão da tela).
// Quem lê não está logado, então vai pela função shared_list_invite_preview, que só responde a quem tem o código.
import { createClient } from '@supabase/supabase-js';

export interface InvitePreview {
  name: string;
  ownerName: string | null;
  memberCount: number;
  posterPath: string | null;
}

const client = createClient(
  import.meta.env.PUBLIC_SUPABASE_URL,
  import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const TIMEOUT_MS = 3000;

// Devolve null se o código não existe ou se o Supabase falhar: a página então mostra a versão genérica.
export async function fetchInvitePreview(code: string): Promise<InvitePreview | null> {
  try {
    const { data, error } = await client
      .rpc('shared_list_invite_preview', { p_code: code })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (error) throw error;

    const row = (data as { name: string; owner_name: string | null; member_count: number; poster_path: string | null }[] | null)?.[0];
    if (!row) return null;
    return { name: row.name, ownerName: row.owner_name, memberCount: row.member_count, posterPath: row.poster_path };
  } catch (error) {
    console.error(error);
    return null;
  }
}
