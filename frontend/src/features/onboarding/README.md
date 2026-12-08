# Onboarding – getting-started video guide

A short "video" that walks a new customer through the product: add contacts → connect the mailbox →
brand kit → AI writes the email → deliverability check → send → track replies.

It opens **automatically the first time a signed-in user reaches the dashboard** (remembered per user
in this browser's localStorage) and can be replayed from the **Guide** button in the top bar or
**Watch the guide** in the account menu.

It isn't a recorded MP4: each chapter is an animated mock of the real screen, so it stays sharp at any
size, works in light/dark mode, and is easy to update when the UI changes. Narration uses the browser's
built-in text-to-speech (free, no files) and can be turned off; captions are always shown.

| File | Role |
|---|---|
| `chapters.ts` | **The script**: chapter titles, narration text, which page each step is on. Edit wording here. |
| `scenes.tsx` | The 8 animated scenes. Everything is driven by `t` (ms since the chapter started), so pause/seek are exact. |
| `primitives.tsx` | Building blocks: mini dashboard `Frame`, moving `Cursor` (stage coordinates), `Appear`, fake inputs/buttons, toast |
| `anim.ts` | Timing helpers (`progress`, `typed`, `countUp`) and the 640×360 stage size |
| `GuidePlayer.tsx` | The player: play/pause, chapter bar (click to jump), captions, narration toggle, "Open this page", end screen |
| `OnboardingGuide.tsx` | The dialog + first-login auto-open. Rendered once in `src/layouts/DashboardLayout.tsx` |
| `guideStore.ts` | `openGuide()` to open it from anywhere; "seen" flag per user |

Keyboard: <kbd>Space</kbd> play/pause, <kbd>←</kbd>/<kbd>→</kbd> previous/next chapter.

**Adding a chapter:** write a scene component in `scenes.tsx` (draw on the 640×360 stage, animate from `t`),
then add an entry to `CHAPTERS` with its narration, `minMs` (how long the animation needs) and `path`.
A chapter moves on when both the animation time and the narration have finished.

To show the guide again for testing: `localStorage.removeItem("rm-guide-seen:<user id>")`, or just
click **Guide** in the top bar.
