# The Wall

   The Wall is a social website for sharing posts
photos, videos, and conversations.

## Features

- Text and photo posts with bold and italic captions
- Video uploads and camera recording
- Public, followers-only, or private video posts
- Videos & Shorts; Shorts are videos up to 60 seconds
- Profiles, follows, comments, likes, and saved posts
- One-to-one private text messages with Matrix E2EE or The Wall chat
- Light and dark themes

## Accounts

Sign in to The Wall to use account features such as:

- Posting
- Messaging

## Messages

The Messages page has two modes:

- **Matrix · E2EE** uses a separate Matrix.org account. Each user signs in to Matrix inside The Wall. The first encrypted setup displays a recovery key; save it somewhere separate and secure. The Wall does not store the Matrix password or recovery key.
- **The Wall** stores message text in Supabase. Row Level Security limits access to conversation participants and only lets a user start or reply to a conversation with someone they follow. This mode is **not end-to-end encrypted**; authorized Supabase project administrators can access the stored messages.

Matrix contacts are limited to followed The Wall accounts that have connected a Matrix ID in the app. Linked Matrix IDs are stored in Supabase and visible to followers and existing conversation partners. This contact restriction applies to The Wall's interface; Matrix accounts can still contact other Matrix users outside The Wall. Matrix room content is sent through Matrix, not stored as plaintext in Supabase.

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
