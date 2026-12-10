---
name: figma-to-code
description: Use whenever you implement or change any UI in apps/web. Maps Figma variables and components to code tokens and reports design mismatches instead of improvising. Use even for small visual tweaks.
---
# Figma to code
Source: 02-frontend-design-brief.md and the Figma file linked in STATE.md. Verify Figma developer integration or MCP availability in current docs.
1. Tokens live in ONE file: apps/web/src/styles/tokens.css. Names mirror Figma variables (color/primary/500 -> --color-primary-500, space/4 -> --space-4).
2. No hard-coded hex, px spacing or font sizes outside tokens (lint or grep check).
3. Component names equal Figma names (Quick-bid chip, Lot Stage, Seat row...).
4. Implement every state in the design: default, hover, focus, pressed, disabled, loading, error, success, empty.
5. Every animation has a prefers-reduced-motion version from the design.
6. Missing screen or state: stop and write a mismatch report (frame, what is missing, proposal). Never invent.
7. Always show "Points only. Never real money." on bidder-facing screens.
