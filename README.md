# Tiny Bit Web Studio — AI-First Full-Stack Portfolio

Portfolio website for presenting full-time AI-First Full-Stack / Product Engineer work alongside freelance web development services (**Nostalgic 8-bit / Minimal** — *"A small world. A developer's story."*).

The site runs in two modes from a single content source: `/` is a full-screen pixel town (walk a hero to a building and its door opens a window with that part of the site: inn = about, guild = works, shop = services and prices, quest board beside the shop, post office = contact and brief helper, library = tech and process with the resume hidden for now, coffee shop = the Owner's coffee career history with the full resume image to view and download, gallery = film photos, tarot tent = `/tarot`). One "เมนู" button holds music on/off, effects on/off, change character and the town map ("ผังเมือง") with walk-to. The second mode `/?view=list` (also via the HUD button) renders the same content as a plain list, server-rendered for search engines, recruiters and visitors without JavaScript. `/lab/town` redirects to `/`.

## Live Site
https://freelance-web-portfolio-two.vercel.app/

## Showcase copy / สำเนาฉบับโชว์
- สำเนานี้ใช้ภาพเมืองแบบ placeholder เพราะชุดภาพต้นฉบับ (Starter Village โดย TheTogi) ไม่อนุญาตให้นำไปเผยแพร่ต่อ
- This copy uses placeholder town art: the original pack (Starter Village by TheTogi) may not be redistributed.
- ไม่รวมไฟล์เรซูเม่ รูปฟิล์ม และภาพหน้าจอระบบจริง แกลเลอรีรูปถ่ายและลิงก์เรซูเม่จึงใช้งานไม่ได้ ส่วนแกลเลอรีภาพหลักฐานถูกซ่อน (ดูได้ที่ Live Site) และเทสต์ที่ตรวจไฟล์เหล่านั้นจะถูกข้าม
- Resume files, film photos and real-system screenshots are not included, so the photo gallery and resume links do not work here, the proof galleries are hidden (see the Live Site), and the tests that check those files are skipped.
- โค้ดเขียนร่วมกับ AI ภายใต้การตรวจสอบของเจ้าของโปรเจกต์ / Code was written with AI under the owner's review.

## Stack
- Next.js 15
- React 19
- TypeScript
- Tailwind CSS 4 with custom design tokens (`globals.css` + `pixel-theme.css`)

## Local development
```bash
cd web
npm ci
node scripts/make-placeholders.mjs
npm run dev
```

Verification scripts in `web/`:
```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Typography & Language Policy
- The primary interface is **Thai-first** (`<html lang="th">`, `th_TH` Open Graph locale) with `IBM Plex Sans Thai` for body prose and UI controls.
- `Press Start 2P` is reserved strictly for short English/numeric pixel labels and handheld HUD tags.
- `TA GBA monothai MAX` is used for hero and section headings and short labels on the town canvas.

## Configuration & Content Rules
- Set `NEXT_PUBLIC_FASTWORK_URL` to the owner's actual Fastwork profile URL before enabling the external Fastwork CTA button. Generic `https://fastwork.co/` fallback links are intentionally disabled.
- Project previews use interactive sample data; the redacted real-system screenshots on the live site are not part of this copy.
- Jai's random lines and welcome box in the town are the owner's approved copy (`jaiRandomLines`, `jaiWelcome` in `web/src/data/portfolio.ts`). The library's resume is hidden for now (`SHOW_RESUME` in `web/src/town/townDialog.ts`).
- Town art: Starter Village by TheTogi (free commercial use, edits allowed, raw files may not be redistributed, so this copy ships placeholders) and Puny Characters by Shade (CC0).
- Automated unit tests: **1,101** `node:test` tests (`npm test`).
- Playwright E2E: 5 smoke flows in `web/tests/e2e/` (config: `web/playwright.config.ts`).
- `/api/tarot` calls Gemini server-side and applies Upstash Redis REST daily limits (Per-IP 20/24h, Global Cap 200/24h, hashed IP with 24h expiry; in-memory fallback when Redis env vars are unset).

## Deployment
The Vercel project Root Directory is `web`. Do not claim a production deployment is updated or publicly accessible unless the exact commit and unauthenticated browser access are confirmed.
