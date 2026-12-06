alter table public.posts
  add column if not exists media_type text not null default 'text',
  add column if not exists video_path text,
  add column if not exists video_duration_seconds numeric(8, 3),
  add column if not exists visibility text not null default 'public';

update public.posts
set media_type = case when image_url is not null then 'image' else 'text' end
where media_type = 'text';

alter table public.posts drop constraint if exists posts_check;
alter table public.posts drop constraint if exists posts_has_content;
alter table public.posts drop constraint if exists posts_media_type_check;
alter table public.posts drop constraint if exists posts_video_metadata_check;
alter table public.posts drop constraint if exists posts_visibility_check;
alter table public.posts
  add constraint posts_has_content check (
    char_length(body) > 0 or image_url is not null or video_path is not null
  ),
  add constraint posts_media_type_check check (media_type in ('text', 'image', 'video')),
  add constraint posts_video_metadata_check check (
    (media_type = 'video' and video_path is not null
      and video_duration_seconds is not null and video_duration_seconds > 0
      and video_duration_seconds <= 600 and image_url is null)
    or (media_type = 'image' and image_url is not null
      and video_path is null and video_duration_seconds is null)
    or (media_type = 'text' and image_url is null
      and video_path is null and video_duration_seconds is null)
  ),
  add constraint posts_visibility_check check (visibility in ('public', 'followers', 'private'));

grant select on public.posts to anon, authenticated;
grant insert, delete on public.posts to authenticated;
grant select on public.follows to anon;

drop policy if exists "Posts are visible to everyone" on public.posts;
drop policy if exists "Posts are visible according to audience" on public.posts;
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

drop policy if exists "Comments are visible to everyone" on public.comments;
drop policy if exists "Comments are visible with their post" on public.comments;
create policy "Comments are visible with their post"
on public.comments for select to anon, authenticated
using (exists (select 1 from public.posts where posts.id = comments.post_id));

drop policy if exists "Authenticated users create comments" on public.comments;
create policy "Authenticated users create comments"
on public.comments for insert to authenticated
with check (
  (select auth.uid()) = author_id
  and exists (select 1 from public.posts where posts.id = comments.post_id)
);

drop policy if exists "Likes are visible to everyone" on public.post_likes;
drop policy if exists "Likes are visible with their post" on public.post_likes;
create policy "Likes are visible with their post"
on public.post_likes for select to anon, authenticated
using (exists (select 1 from public.posts where posts.id = post_likes.post_id));

drop policy if exists "Users add their own likes" on public.post_likes;
create policy "Users add their own likes"
on public.post_likes for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.posts where posts.id = post_likes.post_id)
);

create or replace function public.notify_new_post()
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

create or replace function public.notify_new_comment()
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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-videos',
  'post-videos',
  false,
  52428800,
  array['video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "View videos from visible posts" on storage.objects;
create policy "View videos from visible posts"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'post-videos'
  and exists (
    select 1
    from public.posts
    where posts.video_path = storage.objects.name
  )
);

drop policy if exists "Users upload videos to their own folder" on storage.objects;
create policy "Users upload videos to their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'post-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users delete their own videos" on storage.objects;
create policy "Users delete their own videos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'post-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
