# Video pipeline (Phase 5)

Approved script -> scene plan (<= ~10s per scene, lines never split) -> per scene: one SPEECH job (mode TTS) and one VIDEO job (mode TEXT_TO_VIDEO) routed through the Phase 4 router -> queue -> runner -> adapter -> output stored under `<orgId>/jobs/` and registered as a media asset.

- Submission needs an approved script and the exact accepted price (409 if it changed). A scene with no engine blocks the whole submission.
- Jobs are idempotent per (script version, scene, capability). The runner claims jobs with conditional updates, so redelivery and cancel races are safe.
- Retryable failures requeue up to `maxAttempts`; provider-reported non-retryable errors fail immediately.
- Queue: `QUEUE_DRIVER=bullmq` + `REDIS_URL` (run `npm run start:worker -w apps/api`). Default is an in-process DEV queue that loses work on restart.
- Mock provider: set `ALLOW_MOCK_PROVIDER=true`, register a provider with adapterKey `mock`, add TTS and TEXT_TO_VIDEO models with a verified price. It outputs placeholder text files, never media.

## Not yet in the pipeline
Presenter avatars and voices applied to jobs, image-to-video, lip-sync, webhooks (polling only), fetching real provider output URLs (needs a safe downloader), credit reservation and refunds (Phase 7), rendering and assembly (Phase 6).

## Phase 6: rendering and clips
- `apps/api/src/render`: presets (9:16, 16:9, 1:1, 4:5; low-bandwidth and standard), captions (SRT, 2 rows of 42 chars, speaker labels), clip proposals (whole lines only), FFmpeg builder, render service.
- FFmpeg runs via `spawn` with an argument array (no shell), env stripped to PATH, hard timeout, stderr cap, max 2 concurrent renders per process. Filter strings come from constants and validated hex/numbers only. User text is only ever inside the caption file.
- Landscape sources fit into other ratios with a blurred fill behind a contained copy (no cropping of the subject). Audio, when present, is loudness-normalised.
- Output is validated with ffprobe (H.264, audio track, duration within 1s) before it is stored. Downloads are org-scoped, private, `nosniff`, `no-store`.
- With the demo pipeline there is no presenter footage, so exports are a branded colour card with burned-in captions and silent audio. Caption timing is estimated from word counts until real speech timings exist.

### Not built yet
Durable (BullMQ) render queue and CPU/memory container limits (render runs in the API process; run it in a resource-limited worker container in production), intro/outro, lower thirds, background music, noise reduction, transitions, social copy/hashtags/publish-time suggestions, per-clip metadata package, signed download URLs, assembling provider-generated scenes.
