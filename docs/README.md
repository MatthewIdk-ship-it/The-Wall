# Videos and Shorts

## Publishing

The post composer accepts MP4, WebM, and MOV (`video/quicktime`) files up to 50 MiB and 10 minutes long. Captions share the existing bold and italic formatting controls. On devices with a camera, choose **Record with camera** to record directly in the browser; this needs a secure HTTPS page, browser camera permission, and `MediaRecorder` support.

Videos up to and including 60 seconds appear under **Shorts**. Longer clips appear under **All videos**. Authors can delete their own video posts from the post card.

Video visibility can be set to **Public**, **Your followers**, or **Only me**. Followers means accounts following the author. Existing text and photo posts remain public and do not show the video-audience selector.

## Database and storage setup

For an existing Supabase project:

1. Open the project's SQL Editor.
2. Run `supabase/migrations/20261206_videos_privacy.sql`.
3. Reload The Wall and sign in to upload a video.

For a new project, run `supabase/schema.sql` instead of the incremental migration.

The migration adds video metadata and visibility to `public.posts`, enforces audience access with row-level security, limits comment and like visibility to accessible posts, and creates a private `post-videos` bucket. Video objects are only signed for users who can read the related post; generated playback links expire after 24 hours. Never change this bucket to public: doing so would bypass post visibility.

Supported MIME types are `video/mp4`, `video/webm`, and `video/quicktime`. The bucket limit is 52,428,800 bytes (50 MiB). Short videos are classified from stored duration metadata, and the maximum accepted duration is 600 seconds.

If publishing fails because the database columns are missing, apply the migration and reload the page. If direct recording is unavailable, choose a video file instead or check camera permissions and browser support.
