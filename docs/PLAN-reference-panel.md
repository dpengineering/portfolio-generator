# Reference Panel: earlier posts beside the unit post

Students write the unit/monthly post from memory of what they did over the
unit. Their rotation posts (grades 9–11) or weekly posts (grade 12) already
record it. They just aren't on screen. This puts them there: the unit post's
preview pane can switch to **My posts**, which shows up to four of the
student's own earlier posts. From there they can read them, copy text to
rewrite, and bring photos into their unit post.

Status: **first draft built.** It lives in `refposts.js`, and `unit.html` loads it.

---

## Locked decisions

| Area | Decision |
|------|----------|
| **Where** | It **takes over the right-hand preview pane.** The pane's bar becomes a two-way switch: **Live preview / My posts**. The form on the left is untouched, so students read on the right and write on the left, then switch back. On narrow screens (iPad portrait) the pane sits under the form, as the preview already does. |
| **Which tool** | Unit post only. The rotation post generator doesn't get it. |
| **Sources** | **Files from the device** for everyone: a multi-select file picker for the `.html` downloads. **Drive** too, for signed-in students: a list of their Rotation Posts (grades 9–11) or Weekly Posts (grade 12), newest first, where a tap opens one. Expect most students to use files at first. Canvas is not a source, because it would need a token and a server. |
| **Choosing** | **Hand-picked, up to 4.** Grades 9–11 rotate through all four classrooms before the unit post but may write about only some of them, so nothing is matched automatically. Seniors pick up to four recent weekly posts. |
| **What's accepted** | Rotation/weekly posts only (embedded `#portfolio-data` with `weeks`, no `rubric`). Unit posts, one-pagers, performance reviews, personal-project posts and other files are skipped, with a reason given. A post with **someone else's name** on it (a peer-review download) loads, but with a warning. |
| **Text** | **Clipboard only.** There's no way to insert it into the boxes. Each Learning Moment and Looking Back gets a **Copy** button, and ordinary selection works too. Copying either way shows a brief notice: rewrite it in your own words and connect it to the whole unit (*"…to your progress this month"* for seniors). It appears on every copy (deduplicated while one is still showing), and closes on its own. Nothing is counted or flagged in the downloaded post. |
| **Photos** | Each photo has **Add to: Part 1 / Part 2 / Reflection**. Its caption comes along and can be edited on the left. A full slot is disabled and says why. A photo already in the unit post shows **✓ In Part 1** instead. File Management slots are excluded, since those are file screenshots. |
| **Storage** | **Nothing is stored twice.** Loaded posts live in memory for that visit only. They aren't in the draft, autosave, Drive draft or download. A carried-over photo becomes an ordinary unit-post image, the same as an upload (the weekly post already downscaled it, so it isn't re-encoded). After a reload the panel is empty again, and with Drive it's one tap to bring the posts back. |
| **Key terms** | Not carried over. The word bank already covers the unit's terms. |

---

## How it fits the code

- **`refposts.js`** (new, `?v=N` like the others) holds the panel: parsing, the view, copy, photo carry-over, and the Drive list. `unit.html` calls `refPanel(cfg)` once at boot with:
  - `slots`: Part 1, Part 2 and Reflection. Each has a label, a max, `list()` returning the live image array (looked up at call time, because Clear and Load replace the week card), and `render()` to redraw its thumbnails.
  - `changed()`: `autosave(); updatePreview();`.
  - `monthly()`: whether the post is a senior's monthly post (for the wording and the Drive folder).
  - `me()`: the student's name meta, for the "someone else's post" warning.
- `updatePreview()` calls `refSync()`, so a photo removed on the left loses its ✓ on the right.
- **Parsing** reuses the format every rotation/weekly download already has: text and captions from `#portfolio-data`, and photos from `.gallery[data-group="1|2"] figure img`, matched by order, the same way `weekly.html`'s `parsePortfolioHTML` reads them. Nothing about the rotation post changes.
- **Drive** uses `drive.js`'s existing helpers (`driveFolders`, `driveJSON`, `driveReadText`) under the same `drive.file` permission. Listing never creates a folder. A lapsed sign-in says to tap ☁️ Reconnect Drive, and the device picker still works.

## Labels

- Tabs: the classroom for grades 9–11 (*Machine Shop*, *Art*, …), and the week's focus title for seniors. Unit or date in the subline.
- Date: for seniors, Drive's modified time, or the file's last-modified time for device files. It's only for telling posts apart, never shown in the unit post.

## Later, if wanted

- Remember loaded posts on the device (IndexedDB) so a reload keeps them.
- Highlight the current unit's posts first in the Drive list, by the `_Unit<N>` in the name.
