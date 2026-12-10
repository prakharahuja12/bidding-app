# File 2: Frontend design brief — Team Auction (for Figma / Figma Make / a designer)

**Goes to:** Figma (Figma Make, Figma AI, or a human designer) first. The finished design then goes back to engineering. Requirement IDs (R1–R25) and screen names match the engineering pack so every frame can be traced to a task. Everything marked **proposal** is a strong starting point you are free to improve. Anything about fonts or Figma features marked **verify** should be confirmed in your Figma setup.

---

## 1. Product in one paragraph
Team Auction is a live auction where college seniors bid points (never money) on juniors to build teams for a hackathon or workshop. Seniors bid from their phones in a crowded room, juniors and friends watch the drama live on their phones or a projector, and one admin runs the show from a laptop. The most important thing anyone does: a senior taps one big button to raise a bid in the last few seconds. The UI should leave people feeling **the thrill of draft night, with total confidence that the rules are fair**.

## 2. Audience and context
- **Seniors (bidders, 5–20):** one hand on a phone, eyes flicking between the room and the screen, adrenaline, 5–30 seconds per decision. Mixed phones, many low-end. Often in a dim auditorium, sometimes in bright corridors.
- **Juniors and spectators (200+):** phone in hand, mostly watching; some are the people being bid on, so tone must be warm and never demeaning.
- **Admin (1):** laptop, calm but under pressure; needs dangerous actions (undo, override) to be reachable and impossible to trigger by accident.
- **Projector:** a 1920×1080 Big Screen readable from the back of a hall.
- **Accessibility:** colour-blind users, glare, small screens, 200% text scaling, screen readers.
- **Points only, never real money:** state this on every bidder-facing screen.

## 3. Brand personality and visual direction
**Personality words:** electric, fair, crisp, playful, trustworthy.

**Feels like / not like:**
- Draft-night broadcast, not a casino.
- A printed auction paddle and ledger, not a trading terminal.
- A confident referee, not a nagging pop-up.

**Mood references (in words):** a sports broadcast lower-third; a numbered auction paddle; a seating chart with name cards; ink stamps on paper; a stadium scoreboard at dusk.

**Signature idea: "The lot travels to its seat."** Every team is drawn as a row of numbered empty **seats**. When a player is sold, their lot card shrinks and slides into the winning team's next empty seat, which fills with that team's colour and shape. You see teams being built, not a list changing.

## 4. Make it unique (anti-template rules)
**Avoid:** purple-blue gradients; hero banner + three identical cards; clip-art gavel icons; circular countdown rings; confetti on every bid; the same rounded white card repeated everywhere; stock icon sets used unchanged; lorem ipsum.

**Differentiators:**
1. **Seats, not lists** (the signature idea) used on Teams Board, My Team Sheet, Admin Console, and Big Screen.
2. **Paddle numbers:** every senior has a big numbered paddle ("07") in their team colour and shape, shown in the header and on leading-bidder chips.
3. **The hammer line:** the timer is a thin horizontal line under the player's name that drains left to right, with a small notch marking the "last seconds" window; it turns coral inside that window. No ring.
4. **Stamps:** SOLD and UNSOLD are ink stamps (slightly rotated, rough edge), used once per lot, never decoratively.
5. **Dry auctioneer voice** in microcopy, restrained (Section 10).

## 5. Information architecture
```
Public:        Login · Public Results
Senior:        Waiting Room → Bid Screen ⇄ My Team Sheet (bottom sheet) · Teams Board
Spectator:     Waiting Room → Live View ⇄ Teams Board
Admin:         Admin Setup Hub (Participants · Ranks · Teams · Budget Check · Rules and Settings · Login Codes)
               Admin Console · Audit Log · Results
Display:       Big Screen
Global states: Reconnecting · Offline · Paused · Event Complete · Practice Mode
```
**Navigation model:** Senior: a single main screen plus bottom sheets (no tab bar, to keep the thumb zone for bidding). Spectator: two-item bottom bar (Live, Teams). Admin: left rail on desktop, top tabs on tablet.

**Flows (same names as engineering):**
- **F1 Setup:** Participants (upload CSV → see error report → fix → import) → Ranks → Teams (feasibility) → Budget Check → Rules and Settings → Login Codes → Practice run.
- **F2 Event day:** Login → Waiting Room → Bid Screen or Live View → SOLD/UNSOLD → … → Event Complete → Results.
- **F3 Bidding a lot:** see player → tap +step or custom amount → (confirm if large) → see "You lead" or "Outbid" → timer ends.
- **F4 Disconnect and recover:** Reconnecting banner → bid buttons paused with explanation → full refresh → banner clears.
- **F5 Fixing a mistake:** Admin Console → Pause with reason → Undo / Override / Assign → Resume.
- **F6 Wrap-up:** Results → Export PDF/CSV → Copy share link → Public Results.

## 6. Screen inventory
| Screen | Purpose | Reqs | Content in priority order | Primary / secondary | What makes it feel good |
|---|---|---|---|---|---|
| **Login** | Get in with a code | R1, R25 | Event name; code field (10 characters shown as 5-5, auto-uppercase, paste friendly); "Points only. Never real money." | "Enter auction" / "I lost my code" (explains: ask the admin) | Field accepts paste and scanning; wrong-code message is kind and specific |
| **Waiting Room** | Hold people before start | R1, R8, R15 | "Starting soon" + event name; role chip; connected count; for seniors: paddle number, team seats, budget (if allowed) | none / "Practice rules" link | A calm, living screen: seats gently shimmer as people join |
| **Bid Screen** | The one screen seniors live in | R6, R9, R10, R12, R14, R16 | Header (paddle, connection pill, budget) → Lot Stage (name, Tier badge, skills, branch, base) → Current bid (huge) + leader chip → Hammer line → "Max you can bid" → Quick-bid chips → Seats strip | **+step chips** / "Other amount" | Chip press confirms in under 100 ms visually ("Sending…" then "You lead"); haptic on outbid (**verify** device support) |
| **My Team Sheet** | Roster and budget check | R14, R6 | Budget; max bid; seats (filled and empty); slots left; skill balance hints ("No design yet"); other seniors' budgets only if the admin allowed | Close / none | Seats fill with the junior's initials and price |
| **Live View** | Spectator main screen | R15, R16 | Lot Stage (no controls) → leader and bid → Hammer line → recent sales ticker → team strip | Open Teams Board / mute toggle | Quiet until something happens; then the stage comes alive |
| **Teams Board** | See teams fill | R15 | All teams as seat rows with paddle number; "Mine" filter for seniors | Switch teams / filter | Seats animate on SOLD even if you are on this tab |
| **Admin Setup Hub / Participants** | Import and review people | R2 | CSV dropzone; template download; error report table (row, problem, how to fix); preview of valid rows; counts | "Import N valid rows" / "Download template" | Errors shown before anything is saved; nothing is lost |
| **Admin Setup Hub / Ranks** | Value tiers | R3 | Table: internal code, display label, base, increment, quick-bid steps | Save / add rank | Live preview of what a Tier card looks like |
| **Admin Setup Hub / Teams** | Team shape | R4 | Headcount readout: "25 juniors · 5 seniors · size 5: fits exactly." If not: warning + suggested splits as chips ("5, 5, 5, 4, 4") | Confirm split | Readout updates as you type |
| **Admin Setup Hub / Budget Check** | Is the economy healthy | R5 | Totals vs base value; average per slot; band gauge (too low · healthy · too high); inline editors for budgets/base values | Apply changes | Gauge slides as numbers change |
| **Admin Setup Hub / Rules and Settings** | Event settings | R6, R7, R12, R17 | Order mode, unsold policy, budget visibility, timer length, anti-snipe window/extension/max, bid confirmation threshold | Save | Each setting has a one-line plain-language effect |
| **Admin Setup Hub / Login Codes** | Access | R1 | List with status; generate, revoke, reissue; printable sheet | Generate codes | Print sheet is cut-line friendly |
| **Admin Console** | Run the auction | R17–R21 | Lot + controls; bid stream; seniors table (budget, max bid, slots, connection); team seat rows; queue (skip, reorder, defer); danger zone | **Next / Pause** / Override | Danger actions visually separated and need explicit confirmation |
| **Audit Log** | Accountability | R22 | Filterable table: time, who, action, amount, reason | Export CSV | Reasons readable at a glance |
| **Big Screen** | Projector view | R15, R25 | Giant lot stage; leader; hammer line; team seats grid; SOLD stamp; at the end: final teams | none (display only) | Readable at 15 m; no clutter |
| **Results** | Final outcome | R25 | Final teams; points spent/remaining; per-junior price; bid history drawer | Export PDF / CSV | Teams reveal one by one, skippable |
| **Public Results** | Shareable page | R25 | Teams with names and prices only; "Points only" note | none | Clean, printable |

**Global states:** *Reconnecting* (banner: "Reconnecting… bids paused"), *Offline* (bids disabled with reason), *Paused* (full-width banner with admin's reason; timer frozen and visibly stopped), *Event Complete*, *Practice Mode* (persistent hatched strip: "PRACTICE · nothing here counts").

## 7. Design tokens (proposal, free to improve)
**Theme:** dark is the default for Bid Screen, Live View, Teams Board and Big Screen (dim rooms, projector); admin screens default to light; all screens support both. Contrast targets: WCAG AA minimum (4.5:1 text, 3:1 large text and UI). **Verify every pair with a contrast checker.**

### Colour
| Role | Token | Dark | Light |
|---|---|---|---|
| Background | `color/bg` | #0E1014 | #F7F8FB |
| Surface | `color/surface` | #151922 | #FFFFFF |
| Raised | `color/raised` | #1F2430 | #F0F2F7 |
| Border | `color/border` | #2E3545 | #D9DDE6 |
| Text primary | `color/text/1` | #F7F8FB | #0E1014 |
| Text secondary | `color/text/2` | #B4BBCB | #566078 |
| Text muted | `color/text/3` | #8790A5 | #6B7489 |
| **Primary action (Gavel Amber)** | `color/primary/500` | #FFB020 | #FFB020 |
| Primary hover / pressed | `color/primary/400` / `/600` | #FFC24D / #E39200 | #FFC24D / #E39200 |
| Text on primary | `color/on-primary` | #0E1014 | #0E1014 |
| Amber as text/link | `color/primary/text` | #FFC24D | #8A5600 |
| "You" (my team, my lead) | `color/you` | #2DD4BF | #0B7F73 |
| Last seconds (coral) | `color/urgent` | #FF6B5E | #C2352A |
| Success | `color/success` | #4ADE80 | #167A3E |
| Warning | `color/warning` | #FF8F3F | #B45309 |
| Error | `color/error` | #FF7A7A | #B42318 |
| Info | `color/info` | #6AA9FF | #1F5FBF |

Neutral 9-step (for reference): 900 #0E1014 · 800 #151922 · 700 #1F2430 · 600 #2E3545 · 500 #566078 · 400 #8790A5 · 300 #B4BBCB · 200 #D9DDE6 · 100 #EDEFF4 (50: #F7F8FB).

**Rule:** amber is reserved for actions. Team colours never appear on action buttons.

**Team identity = colour + shape + monogram** (colour is never the only signal). 12 colours; for more than 12 teams reuse a colour with a different shape.
| # | Name | Hex (dark) | Shape |
|---|---|---|---|
| 1 | Coral | #FF6F61 | circle |
| 2 | Tangerine | #FF9F43 | square |
| 3 | Lemon | #F2D544 | triangle |
| 4 | Lime | #9BDB4D | diamond |
| 5 | Mint | #3FD6A1 | hexagon |
| 6 | Cyan | #3CC8E8 | star |
| 7 | Sky | #5B9DFF | circle |
| 8 | Indigo | #8A7BFF | square |
| 9 | Orchid | #C77DFF | triangle |
| 10 | Pink | #FF6FB5 | diamond |
| 11 | Sand | #D9C2A0 | hexagon |
| 12 | Slate | #9AA7BD | star |

Light-mode team colours: darken each about 20% and recheck contrast.

### Typography (proposal)
- **Display and big numbers:** Bricolage Grotesque, 700 (free Google Font; **verify** availability; fallback: system-ui bold).
- **Body and UI:** Instrument Sans, 400/600 (free; **verify**; fallback: system-ui).
- **Numbers:** use tabular figures so the bid never jitters (**verify** the font supports them; fallback: a monospace for amounts only).
- Maximum two families and three weights (phones are low-end).

| Style | Size / line | Weight | Used for |
|---|---|---|---|
| Stage Number | 64 / 64 | 700 | Current bid on phones |
| Display | 40 / 44 | 700 | Junior's name on the stage |
| H1 | 28 / 34 | 700 | Screen titles |
| H2 | 22 / 28 | 600 | Section titles |
| Body L | 18 / 26 | 400 | Key sentences |
| Body | 16 / 24 | 400 | Default |
| Label | 13 / 16 | 600, caps, +4% tracking | Chips, table headers |
| Caption | 12 / 16 | 400 | Footnotes, "Points only…" |
Big Screen: scale ×2.5 (Stage Number 160 / 160, name 96 / 100).

### Spacing, radius, elevation, grid
- **Spacing (4-pt base):** 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64.
- **Radius:** 4 (tags) · 8 (inputs, chips) · 12 (cards) · 20 (sheets) · full (pills, avatars).
- **Elevation:** level 0 flat; level 1 border only (`color/border`); level 2 sheets: 0 8 24 rgba(0,0,0,.35); **live glow** (only on the active lot): 2 px team-colour outline plus 0 0 24 px team-colour at 30%.
- **Borders and dividers:** 1 px `color/border`; no dividers between list items on mobile, use spacing.
- **Breakpoints and grid:** Mobile 360–599 (4 columns, 16 margin, 12 gutter) · Tablet 600–1023 (8 columns, 24 margin, 16 gutter) · Desktop 1024–1919 (12 columns, 32 margin, 24 gutter, max content width 1280) · Big Screen 1920×1080 (12 columns, 64 margin, 32 gutter, keep 5% safe margins).

### Iconography and imagery
2 px stroke, square caps, corner notches at 45° ("ticket punch"), 24 px grid. No photos: juniors have no photos in the data, so avatars are **initials in a rounded square with a Tier mark**. Illustration is limited to the stamp and empty-state seat drawings (flat, two colours).

## 8. Component library
Build as Figma components with variants and auto layout. States to design for **every** interactive component: default, hover (desktop), focus, pressed, disabled, loading, error, success, empty (where it applies).

| Component | Variants | Notes |
|---|---|---|
| **Quick-bid chip** (+5, +10, +20) | normal / above-max (disabled, with reason on tap) / sending / confirmed / rejected | Min 56 px tall, three across, thumb zone. Label shows the resulting total ("+10 → 130"). Above-max chips look unavailable but are still tappable to explain why |
| **Custom amount field** | closed link / open sheet / invalid / over-max | Numeric keypad; shows min and max allowed beneath |
| **Bid confirm sheet** | large-bid threshold | "Bid 180? That is 60% of your budget." Buttons: Confirm bid / Cancel |
| **Lot Stage** | live / paused / sold / unsold / waiting | Name, Tier badge, skill chips, branch, base, current bid, leader chip, hammer line |
| **Hammer line** | running / last-seconds (coral, notch) / extended (brief pulse, "+3 s") / paused (hatched) / ended | Always paired with numeric seconds as text |
| **Tier badge** | Tier 1, 2, 3 … (renamable) | Never shows P1/P2 |
| **Paddle badge** | per team colour and shape | Number in display font |
| **Max-you-can-bid readout** | normal / locked to base price | Plain-language explanation on tap |
| **Budget chip** | normal / low / hidden (for others) | |
| **Seat row (team)** | empty seat (dashed) / filled (initials + price) / just-filled (animates) / locked | The signature component; used in 4 screens |
| **Connection pill** | Live (success) / Reconnecting (warning) / Offline (error) | Icon + text, never colour alone |
| **Banner** | pause with reason / reconnecting / practice strip / info | Full width, sticky |
| **Toast** | outbid / too late / budget limit / sale / admin note | Auto-dismiss 4 s (not for errors needing action); never covers bid chips |
| **Buttons** | primary (amber), secondary (outline), tertiary (text), destructive (coral outline, filled on confirm) | Destructive always needs a confirm step |
| **Inputs / selects / toggles / steppers** | all states | Large targets, visible labels (no placeholder-only labels) |
| **Tables and lists** (admin) | sortable, dense, row states (connected / disconnected / locked to base) | Sticky header; row hover; keyboard navigation |
| **CSV dropzone and error report** | idle / dragging / parsing / errors / ready | Errors in a table with "how to fix" column |
| **Feasibility readout** | fits / warning with options | |
| **Band gauge** | too low / healthy / too high | Text label plus colour |
| **Modal and bottom sheet** | standard / destructive / typed-confirmation (event reset) | |
| **Tabs and left rail** | selected / hover / focus | |
| **Badges and chips** | skill tag, status, "You", "Leading" | |
| **Skeleton loaders** | stage, seat rows, table | Match final layout exactly |
| **Stamp** | SOLD / UNSOLD | Rotated 2°, rough edge, one-shot |
| **Empty states** | no bids yet / no sales yet / no teams yet / queue hidden | Drawn seats, one friendly line |
| **Code card (printable)** | one per user | Name, role, 10-character code in 5-5 groups, cut lines |

## 9. Motion and interaction (the "smooth" spec)
**Principles:** motion explains, never decorates. One important animation at a time. Nothing blocks input. Everything has a reduced-motion version.

**Durations and easing (proposal):** micro-feedback 120–180 ms; transitions 200–300 ms; sheets and screens 300–450 ms; ease-out for entering, ease-in for leaving. The signature travel is the only motion allowed up to 600 ms.

| Moment | Motion | Reduced-motion fallback |
|---|---|---|
| Chip press | Scale to 0.97 in 120 ms; chip shows "Sending…" | No scale; text change only |
| New leading bid | Stage Number rolls (digits flip) 180 ms; leader chip cross-fades to the team's colour | Instant swap, 0 ms |
| You are outbid | Leader chip changes; your "Max you can bid" row flashes `color/urgent` outline once (200 ms); haptic (**verify**) | Static outline for 1 s, no flash |
| Last seconds | Hammer line turns coral; numeric seconds appear large | Colour change and text only |
| Timer extended | Hammer line jumps right with a "+3 s" tag for 800 ms | Tag appears without jump |
| SOLD | Stamp lands (150 ms scale from 1.2 to 1 with slight rotation); then the lot card shrinks (300 ms) and **slides into the team's next empty seat** (up to 600 ms), seat fills with colour and shape | Stamp and seat fill cross-fade (200 ms); no travel; text line "Sold to Team Rohan for 140" |
| UNSOLD | Stamp lands; card fades to the "Second round" pile | Cross-fade |
| Pause | Hammer line hatches; banner slides down 250 ms | Banner appears instantly |
| Reconnecting | Pill pulses at 1.5 s cycle | Static pill with text |
| Screen and sheet changes | Sheets rise 300 ms; screens cross-fade 200 ms | Instant |
| Skeleton to content | 200 ms cross-fade | Instant |
| Admin destructive confirm | Button fills over 400 ms hold-to-confirm for Undo; typed confirmation for Reset | Same, with a visible progress bar |
| Results reveal | Teams reveal one by one (400 ms each), skippable | All visible at once |

**Prototype flows in Figma:** build Smart Animate (or the current equivalent; **verify**) prototypes for F3 Bidding a lot (idle → bid → outbid → last seconds → SOLD), F4 Disconnect and recover, F5 Fixing a mistake, and the Results reveal.

**Optimistic UI:** the chip shows "Sending…" immediately; the server's answer replaces it. Never show "You lead" until confirmed.

**Sound (Live View, Big Screen):** soft tick for new bids, a short hammer for SOLD; mute toggle always visible; sound off by default on phones.

## 10. Content and microcopy
**Voice:** calm, clear, a little dry. Short sentences. Shout only for SOLD. Be kind to juniors; they are people, not merchandise. Never use "bought", "owned", or "cheap" about a person.

| Tone | Example strings |
|---|---|
| Calm | "Starting soon. 18 seniors in the room." · "Next up: Aarav Kulkarni, Tier 2." · "You have 3 seats left." |
| Urgent | "8 seconds." · "You're outbid. Your max is 80." · "Time extended by 3 seconds." |
| Celebratory | "SOLD to Team Rohan for 140." · "Seat 4 of 5 filled." · "Your team is complete." |
| Error and help | "Someone bid first. Try again at 130." · "That's above your max of 80. You need to keep 20 points for your last two seats." · "Connection lost. Bids are paused until you're back." |

**Rules**
- **Buttons:** verbs and results ("Bid 130", "Confirm bid", "Import 24 rows").
- **Errors:** say what happened and what to do next. No codes, no blame.
- **Empty states:** one friendly line plus what will appear ("No bids yet. The first bid opens at 100.").
- **Confirmations:** state the consequence ("Undo the last sale? Rohan's team gets 140 points back and Meera returns to the queue.").
- **Destructive actions:** name the action on the button ("Undo sale", "Reset event"); reset requires typing the event name.
- **Always visible on bidder screens:** "Points only. Never real money."
- **Realistic sample data (use in all frames):** Juniors: Meera Nair (Tier 1, Backend + ML, CSE), Kabir Shah (Tier 2, Frontend, ECE), Anaya Rao (Tier 3, Design, IT), Aarav Kulkarni (Tier 2, Backend, CSE). Seniors: Rohan Mehta (Paddle 07), Sana Qureshi (Paddle 02), Dev Patel (Paddle 11). Tier 1 base 100 (+10), Tier 2 base 80 (+10), Tier 3 base 60 (+5). Budgets 520. Teams named "Team Rohan" etc. (renamable). No lorem ipsum.

## 11. Responsive and platform behaviour
- **Phone portrait (primary, 360 × 640 up):** Lot Stage on top, bid chips in the bottom thumb zone (above the safe area), "Max you can bid" directly above the chips. Everything critical fits without scrolling on a 360 × 640 screen.
- **Phone landscape:** Lot Stage left, controls right.
- **Tablet:** two columns (stage + seat rows).
- **Desktop admin (min 1280 wide):** three-column console; left rail navigation.
- **Big Screen (1920 × 1080):** no scrolling; 5% safe margins; text scaled ×2.5.
- **Touch targets:** 44 px minimum; bid chips 56 px or more; 8 px minimum gap between adjacent chips.
- **Low-end phones:** limit shadows, blur, and large images; design with flat fills (also helps performance).
- **Desktop keyboard:** every admin action reachable by keyboard; visible focus; shortcuts shown in tooltips (for example Space = Pause; **proposal**).

## 12. Accessibility and quality bar
- Contrast AA minimum; verify all pairs in both themes.
- Visible focus ring on every interactive element (2 px `color/primary/500` with 2 px offset).
- Icon-only buttons have text labels or tooltips.
- Colour is never the only signal (team = colour + shape + monogram; urgent = colour + numeric seconds; connection = icon + text).
- Text scales to 200% without hiding the bid chips (design a 200% frame for Bid Screen).
- Screen reader order on Bid Screen: lot name → current bid → leader → time left → max bid → chips. Live announcements for bid changes are polite and throttled (no announcement for every bid in the last seconds; announce "outbid" and "sold").
- Reduced-motion version designed for every animation in Section 9.
- Error messages say how to fix the problem.
- No flashing faster than 3 times per second.

## 13. Figma deliverables requested
- **Pages:** Cover · Foundations (tokens) · Components · Screens (grouped by flow F1–F6) · Prototype flows · Handoff notes.
- **Variables:** colour, spacing, radius, typography; named consistently (for example `color/primary/500`, `space/4`, `radius/12`, `type/stage-number`); light and dark modes.
- **Components:** auto layout, variants, component properties; every state from Section 8 designed, not only the happy path.
- **Frames at each breakpoint:** 360 mobile, 768 tablet, 1280 desktop, 1920 Big Screen; also a 200% text-size Bid Screen frame.
- **Naming:** layers and frames use the exact screen and component names from this brief (and R-IDs in the frame description).
- **Handoff note:** list anything you chose that differs from this brief.

## 14. Ready-to-paste Figma prompt
```
Design "Team Auction": a live, mobile-first points-only auction where college seniors bid
on juniors to build hackathon teams. Seniors bid on phones; 200+ spectators watch on
phones and a 1920x1080 projector; one admin runs it on a laptop. Points only, never money.

Personality: electric, fair, crisp, playful, trustworthy. Draft-night broadcast, not a casino.
Avoid purple gradients, circular countdowns, hero + three cards, clip-art gavels, confetti.

Signature idea: "the lot travels to its seat." Each team is a row of numbered empty seats;
when a player is SOLD, their card shrinks and slides into the winning team's next seat,
which fills with the team's colour and shape. Seniors have numbered auction paddles.
The timer is a thin "hammer line" under the player's name that drains left to right and
turns coral in the last seconds. SOLD/UNSOLD are ink stamps.

Dark theme default (bg #0E1014, surface #151922, text #F7F8FB), light theme for admin.
Primary action colour Gavel Amber #FFB020 with dark text, used only for actions. Teams use
12 colours plus shape plus monogram (colour never the only signal). Fonts: Bricolage Grotesque
for display/numbers, Instrument Sans for UI (verify availability). 4-pt spacing; radius 8/12/20.
Bid chips are 56px tall, three across (+5 +10 +20) in the thumb zone; "Max you can bid"
sits just above them. Hide nothing critical below the fold on a 360x640 phone.

Include all states: connected, reconnecting, offline, paused with reason, last seconds,
extended, sold, unsold, locked to base price. Use realistic data (Meera Nair, Tier 1,
Backend + ML; base 100, +10 steps). Tier labels, never P1/P2.
Microcopy: calm, clear, slightly dry. Every animation needs a reduced-motion version.
```
**Generate these screens first:** (1) Bid Screen (mobile, dark), (2) Live View (mobile), (3) Big Screen (1920 × 1080), (4) Admin Console (desktop), (5) Login.

## 15. Handoff back to Antigravity
1. Share the Figma file and frame links with the engineering side (put the link in `STATE.md`).
2. Export or copy the Figma variables into the project's single tokens file.
3. If you have Figma's developer integration or MCP server set up, let Antigravity read frames directly (**verify** current availability and setup in Figma's docs).
4. **Rule:** the code must match the design. Any mismatch or missing state is reported to the designer, not silently fixed.
