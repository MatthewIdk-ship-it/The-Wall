create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 48),
  handle text not null unique check (handle ~ '^[a-z0-9._-]{3,32}$'),
  avatar_url text,
  banner_url text,
  created_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  image_url text,
  video_path text,
  video_duration_seconds numeric(8, 3),
  media_type text not null default 'text' check (media_type in ('text', 'image', 'video')),
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'private')),
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or image_url is not null or video_path is not null),
  check (
    (media_type = 'video' and video_path is not null
      and video_duration_seconds is not null and video_duration_seconds > 0
      and video_duration_seconds <= 600 and image_url is null)
    or (media_type = 'image' and image_url is not null
      and video_path is null and video_duration_seconds is null)
    or (media_type = 'text' and image_url is null
      and video_path is null and video_duration_seconds is null)
  )
);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 500),
  image_url text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (char_length(body) > 0 or image_url is not null)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.saved_posts (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followed_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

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

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('follow', 'post', 'comment', 'mention')),
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  check (user_id <> actor_id)
);

create index posts_created_at_idx on public.posts (created_at desc);
create index posts_author_id_idx on public.posts (author_id, created_at desc);
create index stories_expires_at_idx on public.stories (expires_at desc);
create index comments_post_id_idx on public.comments (post_id, created_at);
create index direct_messages_conversation_created_idx on public.direct_messages (conversation_id, created_at desc);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index profiles_handle_idx on public.profiles (handle);

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_handle text;
  normalized_handle text;
begin
  requested_handle := new.raw_user_meta_data ->> 'handle';
  if requested_handle is null or requested_handle !~* '^[a-z0-9._-]{3,32}$' then
    raise exception using errcode = '23514', message = 'Invalid username';
  end if;
  normalized_handle := lower(requested_handle);

  insert into public.profiles (id, display_name, handle)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 48),
    normalized_handle
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

create function public.notify_new_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, actor_id, type)
  values (new.followed_id, new.follower_id, 'follow');
  return new;
end;
$$;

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

create trigger on_follow_created
after insert on public.follows
for each row execute procedure public.notify_new_follow();

create function public.notify_new_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  follower record;
  mentioned_handle text[];
  mentioned_profile record;
begin
  if new.visibility <> 'private' then
    for follower in
      select follower_id from public.follows where followed_id = new.author_id
    loop
      insert into public.notifications (user_id, actor_id, type, post_id)
      values (follower.follower_id, new.author_id, 'post', new.id);
    end loop;
  end if;

  if new.visibility = 'public' then
    for mentioned_handle in
      select regexp_matches(coalesce(new.body, ''), '@([A-Za-z0-9_.-]+)', 'g')
    loop
      select id into mentioned_profile from public.profiles
      where handle = lower(mentioned_handle[1]);
      if found and mentioned_profile.id <> new.author_id then
        insert into public.notifications (user_id, actor_id, type, post_id)
        values (mentioned_profile.id, new.author_id, 'mention', new.id);
      end if;
    end loop;
  elsif new.visibility = 'followers' then
    for mentioned_handle in
      select regexp_matches(coalesce(new.body, ''), '@([A-Za-z0-9_.-]+)', 'g')
    loop
      select id into mentioned_profile from public.profiles
      where handle = lower(mentioned_handle[1]);
      if found
        and mentioned_profile.id <> new.author_id
        and exists (
          select 1 from public.follows
          where follower_id = mentioned_profile.id and followed_id = new.author_id
        ) then
        insert into public.notifications (user_id, actor_id, type, post_id)
        values (mentioned_profile.id, new.author_id, 'mention', new.id);
      end if;
    end loop;
  end if;
  return new;
end;
$$;

create trigger on_post_created
after insert on public.posts
for each row execute procedure public.notify_new_post();

create function public.notify_new_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
  post_visibility text;
  mentioned_handle text[];
  mentioned_profile record;
begin
  select author_id, visibility into post_author, post_visibility
  from public.posts where id = new.post_id;
  if post_author <> new.author_id then
    insert into public.notifications (user_id, actor_id, type, post_id, comment_id)
    values (post_author, new.author_id, 'comment', new.post_id, new.id);
  end if;

  for mentioned_handle in
    select regexp_matches(new.body, '@([A-Za-z0-9_.-]+)', 'g')
  loop
    select id into mentioned_profile from public.profiles
    where handle = lower(mentioned_handle[1]);
    if found
      and mentioned_profile.id not in (new.author_id, post_author)
      and (
        post_visibility = 'public'
        or (
          post_visibility = 'followers'
          and exists (
            select 1 from public.follows
            where follower_id = mentioned_profile.id and followed_id = post_author
          )
        )
      ) then
      insert into public.notifications (user_id, actor_id, type, post_id, comment_id)
      values (mentioned_profile.id, new.author_id, 'mention', new.post_id, new.id);
    end if;
  end loop;
  return new;
end;
$$;

create trigger on_comment_created
after insert on public.comments
for each row execute procedure public.notify_new_comment();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.stories enable row level security;
alter table public.comments enable row level security;
alter table public.post_likes enable row level security;
alter table public.saved_posts enable row level security;
alter table public.follows enable row level security;
alter table public.direct_conversations enable row level security;
alter table public.direct_messages enable row level security;
alter table public.matrix_identities enable row level security;
alter table public.notifications enable row level security;

grant select on public.profiles to anon, authenticated;
grant update (display_name, handle, avatar_url, banner_url) on public.profiles to authenticated;
grant select on public.posts to anon, authenticated;
grant insert, delete on public.posts to authenticated;
grant select on public.stories to anon, authenticated;
grant insert, delete on public.stories to authenticated;
grant select on public.comments to anon, authenticated;
grant insert, delete on public.comments to authenticated;
grant select on public.post_likes to anon, authenticated;
grant insert, delete on public.post_likes to authenticated;
grant select, insert, delete on public.saved_posts to authenticated;
grant select on public.follows to anon;
grant select, insert, delete on public.follows to authenticated;
grant select on public.direct_conversations to authenticated;
grant select, insert on public.direct_messages to authenticated;
grant select, insert, update, delete on public.matrix_identities to authenticated;
grant select, update (read) on public.notifications to authenticated;

revoke all on function public.get_or_create_direct_conversation(uuid) from public;
revoke all on function public.set_direct_conversation_matrix_room(uuid, text) from public;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;
grant execute on function public.set_direct_conversation_matrix_room(uuid, text) to authenticated;

create policy "Profiles are visible to everyone"
on public.profiles for select to anon, authenticated using (true);
create policy "Users update their own profile"
on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Posts are visible according to audience"
on public.posts for select to anon, authenticated
using (
  visibility = 'public'
  or author_id = (select auth.uid())
  or (
    visibility = 'followers'
    and exists (
      select 1
      from public.follows
      where follower_id = (select auth.uid())
        and followed_id = posts.author_id
    )
  )
);
create policy "Users create their own posts"
on public.posts for insert to authenticated with check ((select auth.uid()) = author_id);
create policy "Users delete their own posts"
on public.posts for delete to authenticated using ((select auth.uid()) = author_id);

create policy "Active stories are visible to everyone"
on public.stories for select to anon, authenticated using (expires_at > now());
create policy "Users create their own stories"
on public.stories for insert to authenticated with check ((select auth.uid()) = author_id);
create policy "Users delete their own stories"
on public.stories for delete to authenticated using ((select auth.uid()) = author_id);

create policy "Comments are visible with their post"
on public.comments for select to anon, authenticated
using (exists (select 1 from public.posts where posts.id = comments.post_id));
create policy "Authenticated users create comments"
on public.comments for insert to authenticated with check (
  (select auth.uid()) = author_id
  and exists (select 1 from public.posts where posts.id = comments.post_id)
);
create policy "Users delete their own comments"
on public.comments for delete to authenticated using ((select auth.uid()) = author_id);

create policy "Likes are visible with their post"
on public.post_likes for select to anon, authenticated
using (exists (select 1 from public.posts where posts.id = post_likes.post_id));
create policy "Users add their own likes"
on public.post_likes for insert to authenticated with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.posts where posts.id = post_likes.post_id)
);
create policy "Users remove their own likes"
on public.post_likes for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Users view their own saved posts"
on public.saved_posts for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users save their own posts"
on public.saved_posts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users unsave their own posts"
on public.saved_posts for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Authenticated users can view follows"
on public.follows for select to authenticated using (true);
create policy "Users follow from their own account"
on public.follows for insert to authenticated with check ((select auth.uid()) = follower_id);
create policy "Users unfollow from their own account"
on public.follows for delete to authenticated using ((select auth.uid()) = follower_id);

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

create policy "Users read their own notifications"
on public.notifications for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users mark their own notifications read"
on public.notifications for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Post images are publicly readable"
on storage.objects for select to anon, authenticated using (bucket_id = 'post-images');
create policy "Users upload post images to their own folder"
on storage.objects for insert to authenticated with check (
  bucket_id = 'post-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Users delete their own post images"
on storage.objects for delete to authenticated using (
  bucket_id = 'post-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-videos', 'post-videos', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "View videos from visible posts"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'post-videos'
  and exists (select 1 from public.posts where posts.video_path = storage.objects.name)
);
create policy "Users upload videos to their own folder"
on storage.objects for insert to authenticated with check (
  bucket_id = 'post-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Users delete their own videos"
on storage.objects for delete to authenticated using (
  bucket_id = 'post-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$$;

-- Group messaging, media, and one-to-one call signaling.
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
using (public.is_group_conversation_member(id::text, (select auth.uid())));

create policy "Group members see group membership"
on public.group_conversation_members for select to authenticated
using (public.is_group_conversation_member(group_id::text, (select auth.uid())));

create policy "Group members read group messages"
on public.group_messages for select to authenticated
using (public.is_group_conversation_member(group_id::text, (select auth.uid())));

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
