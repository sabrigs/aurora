import { supabase } from '../supabase.js';

// Id do usuário logado; lança 'not_authenticated' sem sessão.
export async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) {
    throw new Error('not_authenticated');
  }
  return userId;
}
