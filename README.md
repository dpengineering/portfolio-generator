# DPEA Portfolios

The student-facing portfolio tools for DPEngineering. Everything is plain
HTML/CSS/JS with no build step, no server, no required accounts, and no database —
each tool runs entirely in the browser and produces a **self-contained
`.html` file** the student submits through Canvas.

**Live:** <https://portfolio.dpeacl.org/>

| Path | Tool | Who | Cadence |
|------|------|-----|---------|
| `/` (`index.html`) | Hub — asks your grade, then shows your tools | everyone | — |
| `/weekly` (`weekly.html`) | Rotation post generator | grades 9–12 | weekly |
| `/unit` (`unit.html`) | Unit post generator (monthly for grade 12) | grades 9–12 | per unit / month |
| `/onepager` (`onepager.html`) | One-pager — a printable intro page for an exhibit | grade 12 | per project |
| `/review` (`review.html`) | Standalone performance review — kept as a fallback, no longer linked | — | — |
| `/grade` (`grade.html`) | Mentor grading tool (performance reviews; hands unit-post links to `/grade-unit`) | mentors | weekly |
| `/grade-unit` (`grade-unit.html`) | Unit/monthly post grader — mentors, and peer reviewers via the hub's Peer Review tile | mentors, grade 12 | per unit / month |
| `/pair` (`pair.html`) | Peer-review pairing tool | teachers | per unit / month |
| `/peer-qr` (`peer-qr.html`) | TV slide with QR codes that open the monthly Canvas assignment (and optional Clever sign-in) in Safari on iPads | teachers | per month |
| `/video2gif/` (`video2gif/index.html`) | Video → GIF converter, linked from the post generators' image sections. Client-side FFmpeg.wasm; `vendor/ffmpeg-core.wasm` (~32 MB) only loads on this page. Needs a served page, not `file://` | grades 9–12 | as needed |

Students in grades 9–11 use the two post generators. Grade 12 fills in a weekly
performance review **inside the rotation post generator**. The review is
submitted on Canvas; the weekly post itself isn't submitted, it's kept for the
senior's end-of-year portfolio site. Canvas is the system of record for every
grade; **no Canvas rubric is used for any assignment.**

### The hub

`index.html` asks once for a name, a **6-digit student ID** (the one on their
Canvas account), a grade, and where the student sits in the
schedule — a **rotation** (A–D) for grades 9–11, or one or more **periods**
(1–4) for grade 12 — and remembers it on the device (`dpea.profile.v1`). It then
shows only the tools that grade needs. Pre-fill never overwrites a field that
already has something in it, so a loaded draft always wins.

**Every field is required.** This is a student's first contact with the system,
and everything downstream depends on it: a name for their posts, a grade to pick
their tools, a rotation or period to pair them for peer review. Next stays
disabled and names the first thing still missing.

The schedule travels with every post as `meta.rotation` / `meta.periods` plus a
derived `meta.peerKey`, which is what peer-review matching pairs on: same
rotation for grades 9–11, same **home period** for grade 12 — the earliest one
they're present for, so periods are stored ascending and the lowest is the key.

Append `?grade=12` to any page to override the stored grade for one page load.
It isn't saved, and it carries through to whichever tool you click. It's there
for demos, mid-year transfers, and a senior sitting in a junior's section. This
is UX scoping, not access control — everything runs client-side.

## Hosting

`portfolio.dpeacl.org` is a custom domain pointed at this repo's GitHub Pages
site, so the tools are served from the repo root (`/unit`, `/grade` — extensionless
URLs work). The custom domain exists because **the student network blocks
`github.io` URLs but not the custom domain.** Mentors are not blocked.

`dpeacl.org` is approved on the district wifi, so the single-file
`*-standalone.html` builds that used to be pasted into Google Sites as a
fallback are retired, along with `tools/build_standalone.py`. They are kept at
the `standalone-archive` tag; restore them with
`git checkout standalone-archive -- portfolio-standalone.html unit-standalone.html tools/build_standalone.py`.

> **`GRADE_URL` is permanent.** `review.html` bakes the grading-tool URL into
> every submission it produces, and those files live forever. The old address
> (`dpengineering.github.io/performance-review/grade`) must stay reachable —
> submissions downloaded before the domain move point at it.

## The post generators

- Fill in a title card (name, project, classroom, grade, unit), Learning Moments,
  captioned photos, and a reflection. Every section is collapsible, so students
  can fold away the parts they aren't working on, with a **Collapse all** button
  in the toolbar; the choice lasts the session and a new visit starts fully
  expanded.
- A **Write · Both · Preview** switch in the top bar shows just the form, both
  panes, or just the preview, remembered on the device. The preview keeps
  updating while hidden. (Weekly and unit posts; the one-pager keeps both,
  since its preview is the fit check.)
- Photos have **◀ ▶** buttons to move them without re-uploading. A move swaps
  neighbours, so a photo can cross from Part 1 into Part 2 and each part keeps
  its count. Arrows rather than drag-and-drop, which doesn't work with touch on
  iPad. Reflection, File Management and one-pager figures move the same way.
- The unit post opens with a required **Overview** (40–75 words): the big
  picture of the update, so a reader gets the goal and key takeaways before
  the detail. It's saved as `intro` and rides in the grading link as `o`.
- The unit post's Project Update is written in **two parts** (130–200 words
  each), each with its own
  pair of photos (four in total), so the finished post reads in chunks rather
  than one wall of text. Each part heads its section `Project Update — pt. N`,
  or a subtitle the student gives it instead. The reflection takes up to two
  more photos, optionally — but anything added still needs a caption.
- A live checklist gates the download until every requirement is met, including
  at least three `*asterisk*` key terms highlighted across the post.
- Download produces one self-contained `.html` named
  `<Initials+Last4>_<Class>_Grade<N>_Unit<N>.html` — no external files needed.
- Drafts autosave locally, and a downloaded post can be re-opened to keep editing.
  `localStorage` is about 5MB and photos overflow it, so when a draft won't fit,
  autosave falls back to saving everything *except* the images and says so —
  a too-big draft costs the student their photos, never their writing.
- iPhone/iPad HEIC photos convert automatically (via the bundled
  [heic2any](https://github.com/alexcorvi/heic2any), MIT).
- A **key term word bank** (grades 9–11) pins under the key terms panel once the
  grade and unit (and, on the rotation post, the classroom) are picked; the unit
  post shows all four rotations as tabs. Tapping a chip types `*term*` into the
  writing box used last, capitalized to start a sentence and lower case inside
  one (names in `tools/keyterms-names.json`, acronyms and anything with a digit
  keep their capitals), and a chip gets a ✓ once the term is highlighted in the
  post. With no list for that unit, the panel looks as it always did.
  The banks come from `keyterms.json`, built from the
  [key terms pages](https://sites.google.com/dpengineering.org/dpea-portfolios/key-terms)
  by [`tools/scrape_keyterms.py`](tools/scrape_keyterms.py). The browser can't
  read Google Sites directly (no CORS header), so edit the Sites pages and a
  [nightly GitHub Action](.github/workflows/keyterms.yml) republishes them (or
  run it now from the Actions tab). If that run fails, a line needs a person:
  run the script on a computer — it asks about anything odd (typos,
  instructions written as terms) and remembers the answers in
  `tools/keyterms-decisions.json` — and commit that file. A
  `*Same as 9.1, plus...` line pulls in that unit's list for the same rotation.
- **My posts** (unit post only, [`refposts.js`](refposts.js)). The preview
  pane's switch swaps the live preview for up to four of the student's own
  rotation/weekly posts, opened from files on the device or, when signed in, from
  Drive. Photos can be added to Part 1, Part 2 or the reflection, with their
  captions. Text can only be copied, and copying reminds students to rewrite it
  for the whole unit/month. Loaded posts are for that visit only, never saved in
  the draft or download. See [the plan](docs/PLAN-reference-panel.md).
- A **personal project** toggle drops the school fields. Personal projects are
  for the student's own content and later publication on their personal site —
  they carry no Canvas or grading requirements, so they never generate a
  performance review.

## The one-pager (grade 12)

[`onepager.html`](onepager.html) makes a single-page introduction to a senior's
exhibit: a title header (project name, the science concepts as a subheader, the
DPEA logo top right), then a **Concept Description** and an **Exhibit
Description**, each with 1–2 captioned figures. It's meant to be printed as a
real one-pager and put up on GitHub Pages to show on an iPad beside the exhibit,
so the download is named for the project, URL-style (`schlieren-effect.html`).
**⬇ Download PDF** opens the print dialog on the preview (choose "Save as
PDF"); **⬇ Download HTML** saves the hostable page.

- **The page never reflows.** It's laid out at true US Letter size (8.5×11in,
  Arial/Helvetica, which are metric-compatible and on every device). On a screen
  the whole page is scaled to fit the window; in print it *is* the page. So a
  line breaks in the same place in the preview, on an iPad and on paper.
- **Figures fill whatever room the writing leaves**, down to a 1.5in floor.
  Past that the page overflows, and the generator measures the preview and
  blocks the download until it fits ("too long by N lines"). Word counts are
  guidance with a floor of 120; fitting on the page is the real ceiling.
- One figure sits beside its caption; two sit side by side, captions beneath.
- It carries **no student ID or schedule** in its embedded data, unlike the
  posts, because it's made to be published. The tile shows only for grade 12.

## The performance review (grade 12)

Seniors fill this in as part of the rotation post, in the same form — see
[`perfreview.js`](perfreview.js), which `weekly.html` loads. It appears only when
`grade === "12"` and the personal-project toggle is off, and it is *built on
demand* rather than hidden, so a grade 9–11 student never has those inputs in
their DOM and the download checklist can't deadlock on fields they can't see.

**Two files, two buttons.** The rotation post and the review download
separately, and they are gated separately: an unfinished rubric never blocks the
portfolio post, which seniors keep for their end-of-year site. The review
additionally requires the post, because it embeds it. The two downloads are
deliberately *not* one click — iPad Safari drops the second of two programmatic
downloads, and a silently missing file is the worst failure available here. A
senior signed in to Google Drive sees only the review's button: it files the
post in Drive itself.

The review's copy of the photos is re-encoded smaller (≤1000px, JPEG q0.7); the
rotation post keeps the originals.

- The student rates 12 rubric items `a`/`m`/`s`/`n`, adds DELTA skills, and sees
  a live self-score.
- Download produces a **static, read-only** page: portfolio content, DELTAs, and
  the student's self-ratings, with no interactive controls — so it renders in
  SpeedGrader's sandboxed preview, which runs no JavaScript.
- The submission's footer carries a **grading link** to `/grade` with the
  student's ratings in the URL fragment. The mentor opens it, the tool is
  prefilled with the self-ratings, they adjust by exception, and copy the
  generated score and comment into Canvas.
- The student's self-score is a reflection mirror only — never the official grade.

Full rubric, weights, and scoring model: [`docs/PLAN-performance-review.md`](docs/PLAN-performance-review.md).
The `WEIGHTS` block is duplicated in `perfreview.js` and `grade.html` — keep them
identical, or the student's self-score and the mentor's score diverge.

`review.html` is the pre-merge standalone version. It still works and still
produces a valid submission, but nothing links to it; it's there as a safety
valve while the fused flow is tested, and can go once that's settled.

## Grading unit/monthly posts

Mentors score each rubric criterion 0–4 beside the writing it grades, in
[`grade-unit.html`](grade-unit.html). The criteria, scoring, and link encoding
live once, in [`unitrubric.js`](unitrubric.js), which both `unit.html` and the
grader load, so the student's self-score and the mentor's score can't drift apart.

- **The link.** Every downloaded Grade 12 post carries a grading link inside its
  Self Grade Rubric section: `/grade#u=…`, the same address as the perf review,
  which `grade.html` hands on to `/grade-unit`. The fragment holds the post's
  text, captions, and self-grade, but not its photos, so mentors check those in
  the post itself. The address is baked into every post, so it must stay reachable.
- **Self-grade.** Grade 12 picks a level per criterion, the same scale mentors
  use, and sees a live self-score. Grades 9–11 keep the checkboxes, which the
  grader maps to estimated levels.
- **Scoring.** Each section averages its criteria; overall =
  60% Project Update + 30% Reflection + 10% File Management, on 0–4.
- **Older posts.** Posts downloaded before the link existed can be dropped into
  `/grade-unit` as an `.html` file, photos included.
- **Rubric changes.** Bump `UR_VERSION` in `unitrubric.js`; the grader shows the
  version a post was written to and warns on a mismatch.
- **Who's grading** comes from how it was opened: the post's link is a mentor,
  the hub's **Peer Review** tile (`/grade-unit?as=peer`, Grade 12) is a peer,
  and a direct visit asks. See [Peer review](#peer-review) for peer mode.
- **Comment boxes.** A toggle adds a comment box to every section and an
  optional note to every criterion; mentors' choice is remembered per browser.

Full design: [`docs/PLAN-unit-grading.md`](docs/PLAN-unit-grading.md).

## Peer review

Peer review runs on the **unit/monthly** post, through Canvas's own peer-review
feature — students and teachers already know it, Canvas already knows who
everyone is, and a student only ever sees the submission assigned to them.

> **Peer reviews live on the assignment the students submitted to.** Canvas
> attaches a review to a submission, so you enable peer review on the unit post
> assignment itself and assign reviews there. A separate "peer review"
> assignment has no submissions to point at and every API call returns 404.
>
> **Addressing gotcha:** the Canvas API docs say the `:submission_id` in the
> peer-review paths is the *student's user id*. On our instance that 404s for
> every student and only the submission's own id works, so the script looks the
> submission ids up and uses those. `--probe` reports which form an instance
> wants, against one real pair, cleaning up after itself.

The one thing Canvas can't do is pair students by rotation or period: its
automatic assignment ignores both. So leave the assignment on **Require Peer
Reviews → Manually Assign** and pair them in two steps:

1. **[`pair.html`](pair.html)** — download all submissions from Canvas, unzip,
   and drop the folder in. It reads each post's own `meta.peerKey`, groups
   students who share a rotation (9–11) or a home period (12), shuffles, and
   pairs them mutually: A reviews B, B reviews A. An odd group ends in a trio
   (A→B→C→A) so everyone still writes exactly one review and receives exactly
   one. Students who didn't submit simply aren't in the download; anything it
   can't pair it says so, rather than dropping it quietly. Export `pairings.json`.
2. **[`tools/assign_peer_reviews.py`](tools/assign_peer_reviews.py)** — run it on
   your machine with a Canvas API token. `--check` first to confirm the token,
   course and assignment setup; then a dry run, which prints every pairing
   without writing; then `--apply`.

Assigning is **idempotent** — anything already assigned is left alone, so a
re-run after a partial failure fills only the gaps and running it twice does
nothing. A pairing that would give someone a **second** review — they already
review, or are already reviewed by, someone from an earlier pairing file — is
listed and skipped, so pairing a late batch can't double up anyone paired the
first time (`--allow-second` assigns it anyway). `--undo` reverses it, and
`--undo --apply` commits that:

```bash
# put a live assignment back the way it was
python3 tools/assign_peer_reviews.py pairings.json --course N --assignment M --undo --apply
```

Undo removes only the pairings in the file you hand it, so a peer review
assigned by hand outside it survives. A review the reviewer has **already
completed** is kept and reported, since removing it would throw away feedback
they actually wrote — `--force` overrides that, deliberately.

The dry run opens by reporting what identity the pairing file actually carries,
and closes with how each student was matched. If that summary says everyone
matched on *the name typed in the post*, the filename ids never made it into the
export — re-export from `pair.html`, which shows the same breakdown before you
download. For the last few students who still can't be placed, `--aliases
fixes.json` takes `{"name they typed": <canvas user id or 6-digit number>}`, so
the correction is reusable next cycle instead of a one-off edit.

**Matching students to Canvas.** A Canvas submissions download names each file
`lastfirst_<user id>_<submission id>_<their file>.html`, and both the name and
the numbers come from Canvas itself — so they match the roster exactly, unlike
the name a student typed into the generator. The pairing export carries, in
order of preference: the student's own 6-digit ID, the numbers from the
filename, and only then a name. The script tries each in turn and reports what
it couldn't place rather than guessing. Nothing is assumed about *which*
number is which: the user id resolves and the submission id matches nobody.

**Testing before a real cycle:** posts made before the hub asked for a rotation
or period have nothing to group by. `pair.html` offers a *treat everyone as one
group* switch for exactly that case, so an existing batch of submissions can be
run end to end. It's a visible switch rather than a silent fallback, because
left on during a real cycle it would pair a 9th grader with a senior.

Reviewers then download their partner's file from Canvas (the peer-review page
offers only the download and a comment box) and open the hub's **Peer Review**
tile, which is `/grade-unit` in peer mode. They drop the file in and:

- score every criterion from a **blank start**; the author's self-grade, their
  comments, and self-score stay hidden until all 8 are scored, then appear
  beside each criterion for comparison;
- write a **comment for each section** (required), plus optional notes per criterion;
- press **Copy review** (enabled once that's all done, with their name filled in
  from the hub profile) and paste it as a **comment** on their partner's submission.

That last step is the one that matters: **Canvas marks a peer review complete
when the reviewer leaves a comment.** The comment includes the peer's score,
labeled as a classmate's estimate rather than a grade.

Peer review used to happen in a mode of the generator itself; that's gone. Peer
data in older drafts and posts is ignored, and posts already reviewed that way
keep the reviewer notes baked into their HTML.

> **iPads: use Canvas in Safari, not the Canvas app.** The app notifies students
> that a peer review is assigned but never shows it. In Safari they can open the
> review, download their partner's post and leave the comment, all in one tab.

### Checking who finished

Canvas only shows peer-review completion on the assignment's peer-review page,
ten students at a time. `--status` fetches all of it at once:

```bash
python3 tools/assign_peer_reviews.py --course N --assignment M --status
python3 tools/assign_peer_reviews.py pairings.json --course N --assignment M --status
```

It prints every assigned review as **done**, **check it** or **not done**, and
writes `peer-review-status.json` (gitignored: it holds names and the comments
themselves). Drop that file on `pair.html` under **Check completion** to get one
alphabetical list you can filter and search, with each comment one click away.
Given the `pairings.json`, it also labels each review by rotation/period and
lists pairings that were planned but never assigned.

**Reviews handed in on a second assignment.** If reviewers also submit to a
separate assignment (their partner's post attached, the review in the text box
or in a comment on their own submission), `--also B` reads that too. Who they
were reviewing still comes from the peer reviews on the main assignment, and
the header check still catches a review of the wrong partner. Repeatable.

```bash
python3 tools/assign_peer_reviews.py pairings.json --course N --assignment M --also B --status
```

### Spreadsheet for mentors

[`tools/peer_review_sheet.py`](tools/peer_review_sheet.py) turns the status
report into an `.xlsx` with a Summary tab and one tab per mentor. Each tab lists
the mentor's students alphabetically in two sections: **reviews of your
students** and **reviews your students wrote**. Each row has links to the Canvas
submissions, the reviewer, the peer score and section scores, and the full comment.

Mentors come from the posts: every 12th-grade weekly and monthly post asks
for one in a required dropdown (`MENTORS` in `shared.js`) and carries it as
`meta.mentor`. It's asked per post, not in the hub profile, because a mentor
can change. A student can **add more mentors** under the first; the first stays
`meta.mentor` for older tools, and `meta.mentors` lists all of them when there's
more than one. The student is on **each mentor's tab** (a roster cell like
"Harlow, Woods" does the same); in practice whoever they worked with more
closely that week grades it. The performance review and
`/grade` show them all. Point the tool at the unzipped submissions download. For posts made
before that field existed, `--mentors` reads a roster (`.xlsx` or `.csv`, with
first name, last name and mentor columns, found by header). The roster wins
over a post, so it also corrects one. `--template` writes a `student,mentor`
CSV of everyone, filled in from both, to check by hand:

```bash
python3 tools/peer_review_sheet.py peer-review-status.json --posts submissions/
python3 tools/peer_review_sheet.py peer-review-status.json --posts submissions/ --mentors roster.xlsx
python3 tools/peer_review_sheet.py peer-review-status.json --mentors roster.xlsx --template mentors.csv
```

**Building the official roster.** When names don't line up between Canvas and
the mentor roster, [`tools/build_mentor_roster.py`](tools/build_mentor_roster.py)
joins an IDs sheet (ID, first, last) to a mentor sheet (first, last, mentor) and
writes `mentors.csv` keyed by student ID, so `--mentors` never matches on a name.
Names that only nearly match are left blank with suggestions, not guessed:

```bash
python3 tools/build_mentor_roster.py --ids roster.xlsx:IDs --mentors "roster.xlsx:Enterprise Groups"
```

Needs `openpyxl`. The output and `mentors*.csv` hold student names and are
gitignored.

"Check it" means the reviewer commented but the comment doesn't look like the
one the grader composes: no `Peer review of …'s … post` header, a missing
`PROJECT UPDATE` / `REFLECTION` / `FILE MANAGEMENT` section (or, for reviews
from the old generator peer mode, `PROJECT UPDATE` / `REFLECTION` /
`RUBRIC FEEDBACK`), a header naming
someone other than the author (pasted on the wrong submission), the same text
as another reviewer, or only an attachment. It's a heuristic for where to look,
not proof: someone could type the header by hand. Canvas marks a review
complete on *any* comment, so this is the only signal that it was a real one.

**No student data leaves your machine.** `pair.html` runs in the browser with no
network calls at all, and the script talks only to Canvas. That's also why the
completion report is made by the script and only *displayed* by `pair.html`: a
web page can't call the Canvas API, and shouldn't hold your token. Nothing is sent to
any third party, and deliberately nothing to an AI service — rosters and student
work shouldn't go there.

## Google Drive (optional)

Students can **Sign in with Google** on the hub, and from then on the generators
file their work into one folder in their own Drive:

```
DPEA Portfolio Data/
  Drafts/                one draft per tool, autosaved as they work, photos included
  Photos/
    ALove_COMP_Grade10_Unit4/   one folder per post, named like the post
      01 - Soldering the motor mount.jpg      numbered in post order,
      02 - Testing the gear ratio.jpg         named for their captions
  Rotation Posts/        grades 9-11
  Unit Posts/
  Weekly Posts/          grade 12
  Monthly Posts/
  Performance Reviews/
  One-Pagers/            made with the first one-pager
  Review Docs/           Google Docs copies of unit posts, for peer comments
```

It's a **bonus, never a requirement.** Downloads still download and drafts still
autosave to the browser, signed in or not, so a student whose sign-in is blocked
loses nothing. Everything lives in [`drive.js`](drive.js); `shared.js`'s
`autosave()` calls one hook in it, and each generator calls `driveTool()` at the
end of its script and `driveSavePost()` after each download.

- **Permission:** `drive.file` only, so the site can see the files it created and
  nothing else. Folders are found by an `appProperties` tag, not their name, so
  students can rename or move them. A trashed folder is recreated.
- **No server, so no refresh token.** A sign-in lasts about an hour. It's kept for
  the browser tab, and when it lapses the toolbar shows **☁️ Reconnect Drive**.
  Saves made in the meantime wait for it.
- **Drafts across devices.** On a device with no draft, the Drive draft opens on
  its own. If this device has a draft but Drive's is newer, the student chooses
  which to keep, and nothing is written to Drive until they do.
- **Clear trashes the Drive draft** (restorable from Drive's Trash for 30 days).
  Otherwise a reload would find no draft on the device and reopen the cleared
  one from Drive. Downloaded posts are never touched.
- **Folders follow the grade.** Sign-in makes Drafts and Photos, plus Rotation
  and Unit Posts for grades 9-11, or Weekly Posts, Monthly Posts and
  Performance Reviews for grade 12 (from the hub profile). Any other folder is
  made the first time something is saved to it: a senior's first one-pager, or
  a junior-year post added with Add earlier work. A post is filed by the grade
  *in the post*, not the profile, so old work lands where it was made.
- **Seniors' performance review files the post too.** Signed in, the
  performance review download also saves the full weekly post (original
  photos, not the review's shrunken copies) to Weekly Posts, and the separate
  Download portfolio button is hidden. Not signed in, both buttons stay.
- **Review Docs for peer comments (unit post).** Signed in, the toolbar shows
  **📝 Review Doc**. It turns the post as it stands (no checklist needed) into a
  Google Doc in `Review Docs/` and opens it. The student shares it with a
  classmate the usual way, who comments and suggests edits, as they did when
  portfolios were Docs. The Doc is **review-only**: the author makes the changes
  in the generator, then resolves the comments. Every tap makes a new Doc, named
  with the date, so re-making one never wipes comments already on an older one.
  Drive converts the upload itself (HTML sent with the Google Docs mimeType), so
  `drive.file` still covers it. It's then switched to **pageless** through the Docs
  API (also covered by `drive.file`; the Docs API must be enabled on the Cloud
  project). If that call fails the Doc just stays paged. Printing still uses pages. The Doc has the headings, paragraphs, key terms
  (bold, highlighted) and captioned photos (re-encoded to 1000px); the rubric,
  File Management and mentor link stay out. Other tools can opt in by passing
  `reviewDoc: () => ({name, html})` to `driveTool()`.
- **Photos are copied out of each saved post** into `Photos/<post name>/`. They
  stay in the post too, so this doubles the storage, on purpose: students get
  photos they can find and reuse. They're read from the post's HTML (every tool
  renders `<figure><img alt="caption">`), so imported posts work the same way.
  Re-saving a post uploads only new or changed photos, and trashes any the post
  no longer has. The cover is included only when it's the student's own photo,
  not a stock reference cover. Performance reviews add no photos, since they
  embed the post's.
- **Add earlier work** (hub, signed in). Posts made before signing in can't
  just be dragged into the folder, because `drive.file` can't see files the site
  didn't create. Instead the student picks their old `.html` downloads, and each
  one is sorted by its embedded data (`#pr-data`: performance review;
  `concept`/`exhibit`: one-pager; `rubric`: unit post; `weeks`: rotation post),
  renamed with the standard name, and saved with its photos. Files that aren't
  ours, and posts whose name doesn't match the student's profile (a classmate's
  post downloaded for peer review), are listed as skipped.
- **One naming scheme.** The standard file names (`rotationPostName`,
  `unitPostName`, `projectSlug`, `perfReviewName` in `shared.js`) are shared by
  downloads and Drive, so a filed copy always has the same name a download gets.
- **Same name, same file.** Re-downloading a fixed post replaces it in Drive
  rather than adding a copy. Drive's version history keeps the old one.
- **Not offered** on `file://` pages or inside the Google Sites embed.
- Bump `drive.js?v=N` in the hub and all three generators when it changes, same
  as `shared.js`.

**Setup:** Google Cloud project `dpea-portfolio` (owned by a dpengineering.org
account), External consent screen, web client with origins
`https://portfolio.dpeacl.org` and `http://localhost:8000`. The client ID is
public by design and sits at the top of `drive.js`. While the consent screen is
in **Testing**, only the listed test users can sign in. Publishing it needs the
[privacy page](privacy.html) and a verified `dpeacl.org`. sbunified.org students
also need district IT to mark the client ID **Trusted** for the student OU.

Approved by district IT in Nov 2026, so `DRIVE_TESTING` at the top of
`drive.js` is `false`. Setting it to `true` labels the hub card **In testing**,
folds it shut, and warns that only test accounts can sign in.

On the generators, a signed-in student doesn't see the "Your work isn't saved
automatically" caution: anything marked `.save-warn` is hidden while the Drive
chip is live, and reappears if the sign-in lapses (☁️ Reconnect Drive). The sign-in button follows
[Google's branding guidelines](https://developers.google.com/identity/branding-guidelines)
(official "G" logo, Roboto Medium, light theme), so don't restyle it to match
the site.

## Running it locally

Open any of the HTML files directly (`file://`) or serve the folder:

```bash
python3 -m http.server 8000
```

> Note: avoid VS Code **Live Server** — its live-reload injection lands inside
> each page's inline script and breaks it. Open the file directly or use a plain
> static server instead.

Bump the `?v=N` on `shared.js` in **every** page that loads it whenever
`shared.js` changes, so district iPads (Safari) pick up the new version without
a hard refresh.
