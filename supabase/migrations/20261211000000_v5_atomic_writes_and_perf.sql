-- Aurora v5: escritas atômicas, índice de consulta e policies mais baratas.
-- Aplicar ANTES de publicar o código da v5 (o app passa a chamar as funções abaixo).
-- Aplicar via SQL Editor ou `supabase db push`.

-- 1. Mudança de status de um título numa única transação -----------------------
-- Antes, o app fazia "remove da lista atual" e "insere na nova" em chamadas separadas: se a segunda
-- falhasse, o título sumia de todas as listas. Aqui as duas etapas (e o favorito) vivem na mesma transação.
-- Roda com os direitos de quem chama (security invoker): a RLS e os triggers continuam valendo.
create or replace function public.set_title_status(
  p_tmdb_id integer,
  p_media_type text,
  p_title text,
  p_poster_path text,
  p_status text,
  p_favorite boolean default false
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_list uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if p_status is null or p_status not in ('to_watch', 'watching', 'watched') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  if p_media_type is null or p_media_type not in ('movie', 'tv') then
    raise exception 'invalid_media_type' using errcode = 'P0001';
  end if;

  -- O banco não aceita o título em duas listas de status: sai das outras antes de entrar na nova.
  delete from public.list_items li
  using public.lists l
  where li.list_id = l.id
    and l.user_id = v_user
    and li.user_id = v_user
    and li.tmdb_id = p_tmdb_id
    and li.media_type = p_media_type
    and l.kind in ('to_watch', 'watching', 'watched')
    and l.kind <> p_status;

  select id into v_list from public.lists where user_id = v_user and kind = p_status;
  if v_list is null then
    raise exception 'list_not_found' using errcode = 'P0001';
  end if;

  insert into public.list_items (list_id, user_id, tmdb_id, media_type, title, poster_path)
  values (v_list, v_user, p_tmdb_id, p_media_type, p_title, p_poster_path)
  on conflict (list_id, tmdb_id, media_type) do nothing;

  -- Favorito exige "watched": o trigger enforce_list_rules garante a regra.
  if p_favorite then
    select id into v_list from public.lists where user_id = v_user and kind = 'favorites';
    if v_list is null then
      raise exception 'list_not_found' using errcode = 'P0001';
    end if;

    insert into public.list_items (list_id, user_id, tmdb_id, media_type, title, poster_path)
    values (v_list, v_user, p_tmdb_id, p_media_type, p_title, p_poster_path)
    on conflict (list_id, tmdb_id, media_type) do nothing;
  end if;
end;
$$;

revoke execute on function public.set_title_status(integer, text, text, text, text, boolean) from public, anon;
grant execute on function public.set_title_status(integer, text, text, text, text, boolean) to authenticated;

-- 2. Onboarding numa única transação ---------------------------------------------
-- Antes: o perfil virava "concluído" e só depois os streamings eram gravados; se a gravação falhasse,
-- a pessoa ficava sem streamings e sem voltar ao onboarding.
create or replace function public.complete_onboarding(
  p_display_name text,
  p_streamings jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_display_name, ''));
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 1 and 60 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if p_streamings is null or jsonb_typeof(p_streamings) <> 'array' or jsonb_array_length(p_streamings) > 100 then
    raise exception 'invalid_streamings' using errcode = 'P0001';
  end if;

  update public.profiles
  set display_name = v_name, onboarding_completed = true
  where user_id = v_user;
  if not found then
    raise exception 'profile_not_found' using errcode = 'P0001';
  end if;

  delete from public.user_streamings where user_id = v_user;

  insert into public.user_streamings (user_id, provider_id, provider_name, logo_path)
  select v_user, (s ->> 'id')::integer, s ->> 'name', s ->> 'logo_path'
  from jsonb_array_elements(p_streamings) as s
  on conflict do nothing;
end;
$$;

revoke execute on function public.complete_onboarding(text, jsonb) from public, anon;
grant execute on function public.complete_onboarding(text, jsonb) to authenticated;

-- 3. Índice para "em quais listas este título está?" -----------------------------
-- Usado pelo trigger enforce_list_rules (exists por user_id + título) e pela consulta de status dos cards.
-- A unique (list_id, tmdb_id, media_type) não ajuda: essas consultas não filtram por lista.
create index if not exists list_items_user_title_idx
  on public.list_items (user_id, tmdb_id, media_type);

-- 4. RLS: auth.uid() avaliado uma vez por consulta, não uma vez por linha ------------
-- Mesma regra de antes, só reescrita com (select auth.uid()) (recomendação do Supabase para o planner
-- reaproveitar o resultado).
alter policy "own profile read" on public.profiles
  using (user_id = (select auth.uid()));
alter policy "own profile update" on public.profiles
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "own lists read" on public.lists
  using (user_id = (select auth.uid()));
alter policy "own custom lists insert" on public.lists
  with check (user_id = (select auth.uid()) and kind = 'custom');
alter policy "own custom lists update" on public.lists
  using (user_id = (select auth.uid()) and kind = 'custom')
  with check (user_id = (select auth.uid()) and kind = 'custom');
alter policy "own custom lists delete" on public.lists
  using (user_id = (select auth.uid()) and kind = 'custom');

alter policy "own list items" on public.list_items
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "own streamings" on public.user_streamings
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "own episodes read" on public.episode_progress
  using (user_id = (select auth.uid()));
alter policy "own episodes insert" on public.episode_progress
  with check (user_id = (select auth.uid()));
alter policy "own episodes delete" on public.episode_progress
  using (user_id = (select auth.uid()));
