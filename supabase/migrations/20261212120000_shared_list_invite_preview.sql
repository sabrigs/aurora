-- Aurora v8: prévia do convite (o que aparece quando o link é colado no WhatsApp, iMessage etc.).
-- Aplicar via SQL Editor ou `supabase db push`.
--
-- Quem gera a prévia (o servidor do Aurora, ou o robô do app de mensagens) não está logado, e a RLS esconde a lista de
-- quem não é membro. Esta função devolve só o que a prévia mostra (nome da lista, quem criou, quantas pessoas e o pôster do
-- último título) para quem tem o código do convite. O código é o segredo: ele já dá acesso à lista inteira.
create or replace function public.shared_list_invite_preview(p_code text)
returns table (name text, owner_name text, member_count integer, poster_path text)
language sql
stable
security definer
set search_path = public
as $$
  select
    l.name,
    p.display_name,
    (select count(*)::integer from public.shared_list_members m where m.list_id = l.id),
    (
      select i.poster_path from public.shared_list_items i
      where i.list_id = l.id and i.poster_path is not null
      order by i.added_at desc
      limit 1
    )
  from public.shared_lists l
  left join public.profiles p on p.user_id = l.owner_id
  where l.invite_code = lower(btrim(coalesce(p_code, '')));
$$;

revoke execute on function public.shared_list_invite_preview(text) from public;
grant execute on function public.shared_list_invite_preview(text) to anon, authenticated;
