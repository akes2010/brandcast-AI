# Social publishing (Phase 8)

## What exists
- **YouTube direct publishing** (official OAuth 2.0 with PKCE + resumable upload), written from Google's public documentation. Tested only against a local fake server. Needs a Google Cloud OAuth client; set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and register `SOCIAL_REDIRECT_URI` (default `APP_URL/dashboard/social`). Check Google's current verification and quota requirements for uploads before launch.
- **Manual publishing package** for every platform (Facebook, Instagram, TikTok, LinkedIn have no adapter yet): video, captions file, thumbnail, caption text and hashtags.
- Scheduling (2 minutes to 90 days ahead, UTC), cancel, retries with backoff (3 attempts) for temporary errors, immediate failure for auth/policy errors.
- Tokens encrypted at rest (AES-256-GCM); disconnect revokes at the platform, wipes stored tokens and cancels pending posts. OAuth state is single-use, user-bound and expires in 10 minutes. Passwords are never requested.
- Captions get the chosen hashtags and, by default, a "This video was created with AI." line.

## Running the scheduler
Posts only go out while a scheduler runs. `SOCIAL_SCHEDULER=api` (default) runs it inside the API process; set `worker` to run it in `npm run start:worker`, or `off`. Claims are atomic, so extra instances are safe.

## Not built
Facebook, Instagram, TikTok and LinkedIn adapters (each needs its own app approval process; check current requirements), analytics retrieval, recovery of posts stuck in PUBLISHING after a crash, streaming large uploads (the video is loaded into memory), platform-specific duration/aspect validation, per-platform AI-label flags beyond the caption line, webhook-based status updates.
