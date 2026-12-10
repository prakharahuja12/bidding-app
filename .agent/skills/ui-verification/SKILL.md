---
name: ui-verification
description: Use when finishing any UI task or milestone in this project. Runs scripted browser checks across phone, desktop and projector viewports, in normal and reduced-motion modes, and attaches screenshots as evidence.
---
# UI verification
- Viewports: 390x844 (Bid Screen, Live View), 360x640 (critical content without scrolling), 1280x800 (Admin Console), 1920x1080 (Big Screen).
- Run each flow twice: normal and prefers-reduced-motion: reduce.
- Multi-phone: use separate Playwright browser contexts (one per senior, several spectators) in one test.
- Network emulation (airplane mode, 20 s) via the browser protocol; assert Reconnecting then correct state.
- Race test: two seniors bid the same amount; loser sees the "someone bid first" message.
- Name screenshots {milestone}-{screen}-{viewport}-{motion}.png and attach them to the walkthrough artifact.
- Verify tool names and flags in the Playwright docs for the lockfile version.
