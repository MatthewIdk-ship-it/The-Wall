-- One-to-one messages and Matrix identity links.
create table public.direct_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  matrix_room_id text,
  created_at timestamptz not null default now(),
  check (user_a < user_b),
  check (created_by in (user_a, user_b)),
  unique (user_a, user_b)
);

create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.direct_conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create table public.matrix_identities (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  matrix_user_id text not null unique check (matrix_user_id ~ '^@[^:[:space:]]+:[^[:space:]]+$'),
  updated_at timestamptz not null default now()
);

create index direct_messages_conversation_created_idx
  on public.direct_messages (conversation_id, created_at desc);

alter table public.direct_conversations enable row level security;
alter table public.direct_messages enable row level security;
alter table public.matrix_identities enable row level security;

grant select on public.direct_conversations to authenticated;
grant select, insert on public.direct_messages to authenticated;
grant select, insert, update, delete on public.matrix_identities to authenticated;

create policy "Conversation participants read their conversations"
on public.direct_conversations for select to authenticated
using ((select auth.uid()) in (user_a, user_b));

create policy "Participants read direct messages"
on public.direct_messages for select to authenticated
using (
  exists (
    select 1
    from public.direct_conversations
    where direct_conversations.id = direct_messages.conversation_id
      and (select auth.uid()) in (direct_conversations.user_a, direct_conversations.user_b)
  )
);

create policy "Participants send messages to followed users"
on public.direct_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1
    from public.direct_conversations
    join public.follows
      on follows.follower_id = (select auth.uid())
     and follows.followed_id = case
       when direct_conversations.user_a = (select auth.uid()) then direct_conversations.user_b
       else direct_conversations.user_a
     end
    where direct_conversations.id = direct_messages.conversation_id
      and (select auth.uid()) in (direct_conversations.user_a, direct_conversations.user_b)
  )
);

create policy "Users manage their own Matrix identity"
on public.matrix_identities for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Followed users' Matrix identities are visible"
on public.matrix_identities for select to authenticated
using (
  exists (
    select 1 from public.follows
    where follows.follower_id = (select auth.uid())
      and follows.followed_id = matrix_identities.user_id
  )
);

create policy "Conversation partners can see Matrix identities"
on public.matrix_identities for select to authenticated
using (
  exists (
    select 1 from public.direct_conversations
    where (select auth.uid()) in (direct_conversations.user_a, direct_conversations.user_b)
      and matrix_identities.user_id in (direct_conversations.user_a, direct_conversations.user_b)
  )
);

create function public.get_or_create_direct_conversation(recipient_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  sender_id uuid := auth.uid();
  first_user uuid;
  second_user uuid;
  conversation_id uuid;
begin
  if sender_id is null then
    raise exception using errcode = '42501', message = 'Sign in to start a conversation.';
  end if;
  if recipient_id is null or recipient_id = sender_id then
    raise exception using errcode = '22023', message = 'Choose another user.';
  end if;
  if not exists (
    select 1 from public.follows
    where follower_id = sender_id and followed_id = recipient_id
  ) then
    raise exception using errcode = '42501', message = 'You can only message users you follow.';
  end if;

  first_user := least(sender_id, recipient_id);
  second_user := greatest(sender_id, recipient_id);

  insert into public.direct_conversations (user_a, user_b, created_by)
  values (first_user, second_user, sender_id)
  on conflict (user_a, user_b) do nothing;

  select id into conversation_id
  from public.direct_conversations
  where user_a = first_user and user_b = second_user;

  return conversation_id;
end;
$$;

create function public.set_direct_conversation_matrix_room(conversation_id uuid, room_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sender_id uuid := auth.uid();
  other_user uuid;
begin
  if sender_id is null or room_id is null or room_id !~ '^![^:[:space:]]+:[^[:space:]]+$' then
    raise exception using errcode = '22023', message = 'Invalid conversation or Matrix room.';
  end if;

  select case when user_a = sender_id then user_b else user_a end
  into other_user
  from public.direct_conversations
  where id = conversation_id and sender_id in (user_a, user_b);

  if other_user is null or not exists (
    select 1 from public.follows
    where follower_id = sender_id and followed_id = other_user
  ) then
    raise exception using errcode = '42501', message = 'You can only message users you follow.';
  end if;

  update public.direct_conversations
  set matrix_room_id = room_id
  where id = conversation_id and matrix_room_id is null;

  if not found and not exists (
    select 1 from public.direct_conversations
    where id = conversation_id and matrix_room_id = room_id
  ) then
    raise exception using errcode = '23505', message = 'A Matrix room is already linked to this conversation.';
  end if;
end;
$$;

revoke all on function public.get_or_create_direct_conversation(uuid) from public;
revoke all on function public.set_direct_conversation_matrix_room(uuid, text) from public;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;
grant execute on function public.set_direct_conversation_matrix_room(uuid, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'direct_messages'
  ) then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'direct_conversations'
  ) then
    alter publication supabase_realtime add table public.direct_conversations;
  end if;
end
$$;
