# The Wall

   The Wall is a social website for sharing posts
photos, videos, and conversations.

## Features

- Text and photo posts with bold and italic captions
- Video uploads and camera recording
- Public, followers-only, or private video posts
- Videos & Shorts; Shorts are videos up to 60 seconds
- Profiles, follows, comments, likes, and saved posts
- Direct and group messaging with videos, voice messages, and one-to-one audio calls
- Light and dark themes

## Accounts

Sign in to The Wall to use account features such as:

- Posting
- Messaging

## Messages

The Messages page has two modes:

- **The Wall** is the default and does not require Matrix. It stores messages and media in Supabase. Row Level Security limits access to participants; new direct chats and groups can be started with people you follow. This mode is **not end-to-end encrypted**. Call signaling is also sent through Supabase and expires after five minutes.
- **Matrix · E2EE** is optional and uses each person's separate Matrix.org account. Direct and group rooms, messages, and media use Matrix encryption. One-to-one calls use Matrix room signaling. The first encrypted setup displays a recovery key; save it separately and securely. The Wall does not store the Matrix password or recovery key.

Both modes support video attachments and recorded voice messages. One-to-one audio calls use WebRTC; The Wall mode may not connect on networks that require a TURN relay. Calls are not recorded or stored by The Wall.

The Wall mode's chat messages, video/audio attachments, and call signaling are not end-to-end encrypted. Authorized Supabase project administrators can access stored text, files, and signaling data. Choose Matrix if you need end-to-end-encrypted chat and media.

Matrix contacts are limited to followed The Wall accounts that have connected a Matrix ID in the app. Linked Matrix IDs are stored in Supabase and visible to followers and existing conversation partners. Matrix groups can include 2 to 19 other followed accounts that have linked Matrix. This contact restriction applies to The Wall's interface; Matrix accounts can still contact other Matrix users outside The Wall. Matrix room content and encrypted media are sent through Matrix, not stored as plaintext in Supabase.

### Supabase setup

For an existing project, apply `supabase/migrations/20261206110000_chat_groups_media_calls.sql` after the private-messaging migration. Fresh installations should use `supabase/schema.sql`. The migration adds group conversations, private media storage policies, and short-lived call signaling. Do not apply the same migration twice.

Chat video and audio files are limited to 50 MB. Group creation supports 2 to 19 other followed users.

### If You Already Have A Video

   To add an already existing video in your gallery
you need to import it to The Wall

## Video Limits And Privacy

- Accepted formats: MP4, WebM, and MOV
- Maximum file size: 50 MiB
- Maximum video length: 10 minutes
- Shorts: videos up to and including 60 seconds
- Video audiences: Public, Your followers, or Only me

   Video files are stored in a private database
