alter table public.direct_messages
  alter column body set default '';

alter table public.direct_messages
  drop constraint if exists direct_messages_body_check;

alter table public.direct_messages
  add column if not exists media_path text,
  add column if not exists media_type text,
  add column if not exists file_name text,
  add column if not exists mime_type text,
  add column if not exists media_size bigint,
  add constraint direct_messages_body_or_media_check
    check (
      char_length(body) <= 4000
      and (char_length(body) > 0 or media_path is not null)
    ),
  add constraint direct_messages_media_metadata_check
    check (
      (media_path is null and media_type is null and file_name is null and mime_type is null and media_size is null)
      or (
        media_path is not null
        and media_type is not null
        and media_type in ('video', 'audio')
        and file_name is not null
        and mime_type is not null
        and media_size is not null
        and media_size > 0
      )
    );

create table public.group_conversations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 64),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_conversation_members (
  group_id uuid not null references public.group_conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.group_conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '',
  media_path text,
  media_type text,
  file_name text,
  mime_type text,
  media_size bigint,
  created_at timestamptz not null default now(),
  check (
    char_length(body) <= 4000
    and (char_length(body) > 0 or media_path is not null)
  ),
  check (
    (media_path is null and media_type is null and file_name is null and mime_type is null and media_size is null)
    or (
      media_path is not null
      and media_type is not null
      and media_type in ('video', 'audio')
      and file_name is not null
      and mime_type is not null
      and media_size is not null
      and media_size > 0
    )
  )
);

create table public.call_signals (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.direct_conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  call_id uuid not null,
  signal_type text not null check (signal_type in ('offer', 'answer', 'candidate', 'reject', 'hangup')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes',
  check (sender_id <> recipient_id),
  check (octet_length(payload::text) <= 32768)
);

create index group_conversation_members_user_idx
  on public.group_conversation_members (user_id, group_id);
create index group_messages_group_created_idx
  on public.group_messages (group_id, created_at desc);
create index call_signals_recipient_created_idx
  on public.call_signals (recipient_id, created_at desc);

alter table public.group_conversations enable row level security;
alter table public.group_conversation_members enable row level security;
alter table public.group_messages enable row level security;
alter table public.call_signals enable row level security;

grant select on public.group_conversations, public.group_conversation_members to authenticated;
grant select, insert on public.group_messages to authenticated;
grant select, delete on public.call_signals to authenticated;
grant insert (conversation_id, sender_id, recipient_id, call_id, signal_type, payload)
  on public.call_signals to authenticated;

create function public.is_group_conversation_member(p_group_id text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id = (select auth.uid())
    and exists (
      select 1 from public.group_conversation_members
      where group_id::text = p_group_id and user_id = p_user_id
    );
$$;

revoke all on function public.is_group_conversation_member(text, uuid) from public;
grant execute on function public.is_group_conversation_member(text, uuid) to authenticated;

create policy "Group members read their groups"
on public.group_conversations for select to authenticated
using (
  public.is_group_conversation_member(id::text, (select auth.uid()))
);

create policy "Group members see group membership"
on public.group_conversation_members for select to authenticated
using (
  public.is_group_conversation_member(group_id::text, (select auth.uid()))
);

create policy "Group members read group messages"
on public.group_messages for select to authenticated
using (
  public.is_group_conversation_member(group_id::text, (select auth.uid()))
);

create policy "Group members send group messages"
on public.group_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.is_group_conversation_member(group_id::text, (select auth.uid()))
);

create policy "Call participants read their signals"
on public.call_signals for select to authenticated
using (recipient_id = (select auth.uid()) and expires_at > now());

create policy "Conversation participants send call signals"
on public.call_signals for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.direct_conversations
    where direct_conversations.id = call_signals.conversation_id
      and (select auth.uid()) in (direct_conversations.user_a, direct_conversations.user_b)
      and call_signals.recipient_id in (direct_conversations.user_a, direct_conversations.user_b)
      and call_signals.recipient_id <> (select auth.uid())
  )
);

create policy "Call recipients remove consumed signals"
on public.call_signals for delete to authenticated
using (recipient_id = (select auth.uid()));

create function public.create_group_conversation(p_name text, p_member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  creator_id uuid := auth.uid();
  group_id uuid;
  member_count integer;
begin
  if creator_id is null then
    raise exception using errcode = '42501', message = 'Sign in to create a group.';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 1 and 64 then
    raise exception using errcode = '22023', message = 'Group names must be 1 to 64 characters.';
  end if;
  if p_member_ids is null or cardinality(p_member_ids) not between 2 and 19 then
    raise exception using errcode = '22023', message = 'Choose between 2 and 19 other people.';
  end if;

  select count(distinct member_id) into member_count
  from unnest(p_member_ids) as requested(member_id)
  where member_id is not null and member_id <> creator_id;
  if member_count <> cardinality(p_member_ids) then
    raise exception using errcode = '22023', message = 'Group members must be unique and cannot include you.';
  end if;
  if (
    select count(*)
    from unnest(p_member_ids) as requested(member_id)
    join public.follows on follows.follower_id = creator_id and follows.followed_id = requested.member_id
  ) <> member_count then
    raise exception using errcode = '42501', message = 'You can only add people you follow.';
  end if;

  insert into public.group_conversations (name, created_by)
  values (trim(p_name), creator_id)
  returning id into group_id;

  insert into public.group_conversation_members (group_id, user_id)
  values (group_id, creator_id);
  insert into public.group_conversation_members (group_id, user_id)
  select group_id, member_id from unnest(p_member_ids) as requested(member_id);

  return group_id;
end;
$$;

revoke all on function public.create_group_conversation(text, uuid[]) from public;
grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;

create function public.prune_expired_call_signals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.call_signals where expires_at <= now();
  return null;
end;
$$;

revoke all on function public.prune_expired_call_signals() from public;
create trigger prune_expired_call_signals_before_insert
before insert on public.call_signals
for each statement execute function public.prune_expired_call_signals();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-media',
  'message-media',
  false,
  52428800,
  array['video/mp4', 'video/webm', 'video/quicktime', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/mpeg', 'audio/mp4', 'audio/aac']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Participants read private message media"
on storage.objects for select to authenticated
using (
  bucket_id = 'message-media'
  and (
    (
      split_part(name, '/', 1) = 'direct'
      and exists (
        select 1 from public.direct_conversations
        where direct_conversations.id::text = split_part(storage.objects.name, '/', 2)
          and (select auth.uid()) in (direct_conversations.user_a, direct_conversations.user_b)
      )
    )
    or (
      split_part(name, '/', 1) = 'group'
      and public.is_group_conversation_member(split_part(storage.objects.name, '/', 2), (select auth.uid()))
    )
  )
);

create policy "Participants upload private message media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'message-media'
  and split_part(name, '/', 3) = (select auth.uid())::text
  and (
    (
      split_part(name, '/', 1) = 'direct'
      and exists (
        select 1 from public.direct_conversations
        where direct_conversations.id::text = split_part(storage.objects.name, '/', 2)
          and (select auth.uid()) in (direct_conversations.user_a, direct_conversations.user_b)
          and exists (
            select 1 from public.follows
            where follows.follower_id = (select auth.uid())
              and follows.followed_id = case
                when direct_conversations.user_a = (select auth.uid()) then direct_conversations.user_b
                else direct_conversations.user_a
              end
          )
      )
    )
    or (
      split_part(name, '/', 1) = 'group'
      and public.is_group_conversation_member(split_part(storage.objects.name, '/', 2), (select auth.uid()))
    )
  )
);

create policy "Owners delete their private message media"
on storage.objects for delete to authenticated
using (
  bucket_id = 'message-media'
  and split_part(name, '/', 3) = (select auth.uid())::text
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_conversations'
  ) then
    alter publication supabase_realtime add table public.group_conversations;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_conversation_members'
  ) then
    alter publication supabase_realtime add table public.group_conversation_members;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_messages'
  ) then
    alter publication supabase_realtime add table public.group_messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'call_signals'
  ) then
    alter publication supabase_realtime add table public.call_signals;
  end if;
end
$$;
