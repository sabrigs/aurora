-- Aurora v8: listas compartilhadas (várias pessoas adicionam títulos na mesma lista, como colaboradores de uma playlist).
-- Aplicar ANTES de publicar o código da v8. Aplicar via SQL Editor ou `supabase db push`.
--
-- Ficam em tabelas próprias, separadas de `lists`/`list_items`: lá cada item pertence a quem criou a lista e as listas de
-- sistema têm regras de exclusividade. Aqui o item é da lista (e guarda quem adicionou), e estar numa lista compartilhada
-- NÃO conta como "adicionado" nos cards nem esconde o título da busca.

-- 1. Tabelas --------------------------------------------------------------------
create table public.shared_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  -- Código do link de convite (12 caracteres hexadecimais aleatórios). Quem tem o código entra na lista.
  invite_code text not null unique check (invite_code ~ '^[a-f0-9]{12}$'),
  created_at timestamptz not null default now()
);

create table public.shared_list_members (
  list_id uuid not null references public.shared_lists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'contributor')),
  joined_at timestamptz not null default now(),
  primary key (list_id, user_id)
);

create index shared_list_members_user_idx on public.shared_list_members (user_id);
-- Cada lista tem exatamente um admin (o dono).
create unique index shared_list_members_one_owner on public.shared_list_members (list_id) where role = 'owner';

create table public.shared_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shared_lists (id) on delete cascade,
  tmdb_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  title text not null check (char_length(title) between 1 and 300),
  poster_path text check (poster_path is null or poster_path ~ '^/[A-Za-z0-9_.-]{1,100}$'),
  -- Quem adicionou (aparece como a inicial no card). Se a conta for apagada, o título fica sem autoria.
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now(),
  -- Título repetido não entra duas vezes na mesma lista.
  unique (list_id, tmdb_id, media_type)
);

create index shared_list_items_list_added_idx on public.shared_list_items (list_id, added_at desc);

-- 2. Funções de apoio para as policies ----------------------------------------------
-- security definer: consultam `shared_list_members` sem passar pela RLS dela (senão a policy chamaria a si mesma).
create or replace function public.is_shared_list_member(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shared_list_members
    where list_id = p_list_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.is_shared_list_owner(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shared_list_members
    where list_id = p_list_id and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

revoke execute on function public.is_shared_list_member(uuid) from public, anon;
revoke execute on function public.is_shared_list_owner(uuid) from public, anon;
grant execute on function public.is_shared_list_member(uuid) to authenticated;
grant execute on function public.is_shared_list_owner(uuid) to authenticated;

-- 3. RLS e permissões ----------------------------------------------------------------
alter table public.shared_lists enable row level security;
alter table public.shared_list_members enable row level security;
alter table public.shared_list_items enable row level security;

-- Só o necessário: criar lista e entrar por convite passam pelas funções abaixo; o resto é leitura e remoção.
revoke all on public.shared_lists from anon, authenticated;
revoke all on public.shared_list_members from anon, authenticated;
revoke all on public.shared_list_items from anon, authenticated;

grant select, delete on public.shared_lists to authenticated;
grant update (name) on public.shared_lists to authenticated;
grant select, delete on public.shared_list_members to authenticated;
grant select, delete on public.shared_list_items to authenticated;
grant insert (list_id, tmdb_id, media_type, title, poster_path, added_by) on public.shared_list_items to authenticated;

create policy "members read shared lists" on public.shared_lists
  for select using (public.is_shared_list_member(id));
create policy "owner renames shared list" on public.shared_lists
  for update using (public.is_shared_list_owner(id)) with check (public.is_shared_list_owner(id));
create policy "owner deletes shared list" on public.shared_lists
  for delete using (public.is_shared_list_owner(id));

create policy "members read members" on public.shared_list_members
  for select using (public.is_shared_list_member(list_id));
-- Colaborador sai da lista (apaga a própria linha); o admin remove colaboradores. O admin não sai: apaga a lista.
create policy "leave or remove contributor" on public.shared_list_members
  for delete using (
    role = 'contributor'
    and (user_id = (select auth.uid()) or public.is_shared_list_owner(list_id))
  );

create policy "members read items" on public.shared_list_items
  for select using (public.is_shared_list_member(list_id));
create policy "members add items" on public.shared_list_items
  for insert with check (public.is_shared_list_member(list_id) and added_by = (select auth.uid()));
-- Cada um remove o que adicionou; o admin remove qualquer título.
create policy "remove own items or owner removes any" on public.shared_list_items
  for delete using (
    public.is_shared_list_owner(list_id)
    or (added_by = (select auth.uid()) and public.is_shared_list_member(list_id))
  );

-- 4. Limite de títulos por lista ---------------------------------------------------------
create or replace function public.enforce_shared_list_item_cap()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.shared_list_items where list_id = new.list_id) >= 500 then
    raise exception 'shared_list_full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_shared_list_item_cap() from public, anon, authenticated;

create trigger shared_list_items_cap
  before insert on public.shared_list_items
  for each row execute function public.enforce_shared_list_item_cap();

-- Itens não são editados: para mudar, remove e adiciona de novo.
create or replace function public.forbid_shared_list_item_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'shared_list_items_are_immutable' using errcode = 'P0001';
end;
$$;
revoke execute on function public.forbid_shared_list_item_update() from public, anon, authenticated;

create trigger shared_list_items_forbid_update
  before update on public.shared_list_items
  for each row execute function public.forbid_shared_list_item_update();

-- 5. Funções chamadas pelo app (RPC) ------------------------------------------------------
-- Criar a lista: o dono entra como admin. No máximo 20 listas por dono.
create or replace function public.create_shared_list(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_list uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 1 and 60 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if (select count(*) from public.shared_lists where owner_id = v_user) >= 20 then
    raise exception 'too_many_lists' using errcode = 'P0001';
  end if;

  insert into public.shared_lists (owner_id, name, invite_code)
  values (v_user, v_name, substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
  returning id into v_list;

  insert into public.shared_list_members (list_id, user_id, role) values (v_list, v_user, 'owner');
  return v_list;
end;
$$;

-- Entrar pelo código do convite. Quem já está na lista só recebe o id (pode abrir o link de novo sem erro).
-- No máximo 20 pessoas por lista.
create or replace function public.join_shared_list(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_list uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  -- Trava a linha da lista: dois convites simultâneos não passam do limite.
  select id into v_list from public.shared_lists where invite_code = lower(btrim(coalesce(p_code, ''))) for update;
  if v_list is null then
    raise exception 'invalid_code' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.shared_list_members where list_id = v_list and user_id = v_user) then
    return v_list;
  end if;
  if (select count(*) from public.shared_list_members where list_id = v_list) >= 20 then
    raise exception 'list_full' using errcode = 'P0001';
  end if;

  insert into public.shared_list_members (list_id, user_id, role) values (v_list, v_user, 'contributor');
  return v_list;
end;
$$;

-- Nomes de quem está na lista. `profiles` só é legível pelo próprio dono, então a lista de nomes passa por aqui
-- (e só funciona para quem é membro da lista).
create or replace function public.get_shared_list_members(p_list_id uuid)
returns table (member_id uuid, display_name text, role text, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_shared_list_member(p_list_id) then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;

  return query
    select m.user_id, p.display_name, m.role, m.joined_at
    from public.shared_list_members m
    left join public.profiles p on p.user_id = m.user_id
    where m.list_id = p_list_id
    order by (m.role = 'owner') desc, m.joined_at;
end;
$$;

-- Novo link de convite: o anterior deixa de funcionar (para quem foi removido não voltar pelo mesmo link). Só o admin.
create or replace function public.regenerate_invite_code(p_list_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not public.is_shared_list_owner(p_list_id) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  update public.shared_lists set invite_code = v_code where id = p_list_id;
  return v_code;
end;
$$;

revoke execute on function public.create_shared_list(text) from public, anon;
revoke execute on function public.join_shared_list(text) from public, anon;
revoke execute on function public.get_shared_list_members(uuid) from public, anon;
revoke execute on function public.regenerate_invite_code(uuid) from public, anon;
grant execute on function public.create_shared_list(text) to authenticated;
grant execute on function public.join_shared_list(text) to authenticated;
grant execute on function public.get_shared_list_members(uuid) to authenticated;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;
