#!/usr/bin/env python3
"""Copy each peer review onto a grading assignment, so mentors grade it in SpeedGrader.

Students review on the assignment they submitted to (the rough draft), using
Canvas's own peer review. Their review is a comment on the PARTNER's
submission, and with Canvas's random pairing the partner is often in another
period. A mentor grading Student A would have to go and find it.

This puts it where the mentor already is. For every reviewer A of a post by B:

  - a comment on A's submission on the grading assignment, with B's post (.html)
    attached
  - then A's comments on B's post, copied there as comments

so SpeedGrader on A shows the post (one click away) and A's review together in
the comment panel, and the mentor's score lands in the gradebook with no
spreadsheet in between.

--submit does the cleaner version: B's post is submitted AS A's submission, so
it fills SpeedGrader's main pane beside A's review. That needs Canvas to let
you submit for a student; without it, the default (a comment with the post
attached) works for any teacher.

Usage
-----
    export CANVAS_URL=https://yourdistrict.instructure.com
    export CANVAS_TOKEN=...

    # dry run: who gets which post, and how many comments come along
    python3 tools/copy_peer_reviews.py --course 1234 --from 5678 --to 9012

    # also print the start of every comment that would be copied
    python3 tools/copy_peer_reviews.py --course 1234 --from 5678 --to 9012 --show

    # copy for one student first, then look at them in SpeedGrader
    python3 tools/copy_peer_reviews.py --course 1234 --from 5678 --to 9012 --only "Ada Lovelace" --apply

    # then everyone (comments already copied are skipped, so re-running is safe)
    python3 tools/copy_peer_reviews.py --course 1234 --from 5678 --to 9012 --apply

--from is the assignment the students submitted to and reviewed on.
--to is the grading assignment. Any submission type works, "No submission"
included. It must be published, and have its grade posting set to Manual so
students aren't notified as each comment is copied. The dry run checks all of that, and --apply refuses to run
until it's right.

--only takes a name (or part of one) or a Canvas user id, and limits the run to
that reviewer. Without --apply, nothing in Canvas changes. Nothing is written
to disk either: this repo is public, and the output names students.

The copied comments are posted by you (the token's owner), not by the student,
so each one opens with a line saying whose review it is and of whose post.
"""
import argparse, json, os, re, sys, uuid, urllib.error, urllib.request

from assign_peer_reviews import api, api_list, fetch_existing, html_to_text, check_comment


def fetch_sections(base, token, course):
    """user id -> section name(s), e.g. 'Period 3'."""
    out = {}
    for sec in api_list(base, token, f"/api/v1/courses/{course}/sections",
                        {"include[]": "students"}):
        for s in sec.get("students") or []:
            out.setdefault(s["id"], []).append(sec.get("name") or str(sec["id"]))
    return {k: ", ".join(sorted(v)) for k, v in out.items()}


def post_files(sub):
    """The post: the .html attachments on the author's current submission."""
    atts = sub.get("attachments") or []
    html = [a for a in atts if (a.get("display_name") or a.get("filename") or "")
            .lower().endswith((".html", ".htm"))]
    return html, [a for a in atts if a not in html]


def check_target(base, token, course, target, reviewers, label, submit=False):
    """Is the grading assignment ready? Returns (ok, {reviewer: {comments, submitted}})."""
    asg, _ = api(base, token, f"/api/v1/courses/{course}/assignments/{target}")
    print(f"Grading assignment: {asg.get('name')} ({target})")
    ok = True

    def line(good, text, fix=""):
        nonlocal ok
        print(f"  {'ok' if good else ' !'}  {text}")
        if not good and fix:
            print(f"      {fix}")
        ok = ok and good

    line(asg.get("published"), "published" if asg.get("published") else "not published",
         "Publish it: Canvas won't take a comment or a grade on an unpublished assignment.")
    types = asg.get("submission_types") or []
    if submit:
        line("online_upload" in types, f"submission type: {', '.join(types) or 'none'}",
             "--submit needs Online → File Uploads (with .html allowed).")
    else:
        print(f"  --  submission type: {', '.join(types) or 'none'} (any works; the post goes in a comment)")
    line(bool(asg.get("post_manually")),
         "grade posting: " + ("Manual" if asg.get("post_manually") else "Automatic"),
         "Set Grade Posting Policy to Manual (gradebook → the assignment's ⋮ menu), so\n"
         "      students don't get a notification for every copied comment.")
    if asg.get("peer_reviews"):
        line(False, "peer reviews are turned on",
             "Turn them off here: this assignment only holds the grade.")
    subs = api_list(base, token, f"/api/v1/courses/{course}/assignments/{target}/submissions",
                    {"include[]": "submission_comments"})
    there = {s["user_id"]: {"comments": [(cm.get("comment") or "", len(cm.get("attachments") or []))
                                         for cm in s.get("submission_comments") or []],
                            "submitted": bool(s.get("submitted_at") and s.get("attachments"))}
             for s in subs if s["user_id"] in reviewers}
    started = sorted((u for u, x in there.items()
                      if x["submitted"] or any(is_ours(t) for t, _ in x["comments"])),
                     key=lambda u: str(label.get(u, u)).lower())
    if started:
        print(f"  --  {len(started)} reviewer(s) already have copies here; "
              "only what's missing will be added:")
        for u in started:
            print(f"        {label.get(u, u)}")
    return ok, there


# ---- apply ------------------------------------------------------------------
STEP = ""          # the Canvas call in flight, so a failure says which one


def step(text):
    global STEP
    STEP = text


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def download(token, url):
    """The bytes of a Canvas file. The token is never forwarded past a redirect."""
    req = urllib.request.Request(url)
    req.add_unredirected_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def multipart(fields, filename, content, ctype):
    b = uuid.uuid4().hex
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
             for k, v in fields.items()]
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\n'
                 f"Content-Type: {ctype}\r\n\r\n".encode() + content + b"\r\n")
    return b"".join(parts) + f"--{b}--\r\n".encode(), f"multipart/form-data; boundary={b}"


def upload_for(base, token, course, target, user_id, att, for_submission=False):
    """Upload a copy of a Canvas file for user_id's submission or a comment on it; return its id.

    Canvas's three-step upload: ask Canvas for an upload slot, send the bytes to
    the storage URL it names (without our token: it's another host), then
    confirm with Canvas if the storage service redirects back to it.
    """
    step("1/4 download the partner's post")
    content = download(token, att["url"])
    fname = att.get("display_name") or att.get("filename") or "post.html"
    ctype = att.get("content-type") or "text/html"
    # --submit puts the file in the student's submission files, the documented
    # way to submit for them. Otherwise it's a comment file, which a teacher
    # can always attach.
    kind = "files" if for_submission else "comments/files"
    step(f"2/4 ask Canvas for an upload slot ({kind})")
    slot, _ = api(base, token, f"/api/v1/courses/{course}/assignments/{target}"
                  f"/submissions/{user_id}/{kind}", method="POST",
                  data={"name": fname, "size": len(content), "content_type": ctype})
    body, btype = multipart(slot.get("upload_params") or {}, fname, content, ctype)
    req = urllib.request.Request(slot["upload_url"], data=body, method="POST")
    req.add_header("Content-Type", btype)
    # Canvas's docs: confirm with a GET to the Location storage hands back, or
    # the file may never be marked available -- and Canvas silently leaves an
    # unavailable file off a comment. The file is yours (a comment file), so the
    # GET is allowed; if it isn't, fall back to the id in the reply.
    step("3/4 send the file to Canvas's file storage")
    got, where = {}, None
    try:
        with urllib.request.build_opener(_NoRedirect).open(req, timeout=120) as r:
            raw, where = r.read(), r.headers.get("Location")
        got = json.loads(raw or "null") or {}
        where = got.get("location") or where
    except urllib.error.HTTPError as e:              # a 3xx lands here: no redirect handler
        if e.code not in (301, 302, 303):
            raise
        where = e.headers.get("Location")
    if where:
        conf = urllib.request.Request(where)
        conf.add_unredirected_header("Authorization", f"Bearer {token}")
        step("3/4 confirm the upload with Canvas")
        try:
            with urllib.request.urlopen(conf, timeout=60) as r:
                return json.loads(r.read())["id"]
        except urllib.error.HTTPError as e:
            if e.code != 403:
                raise
            print(f"      (confirm refused, 403; using the id from the upload reply)")
    if got.get("id"):
        return got["id"]
    m = re.search(r"/files/(\d+)", where or "")
    if m:
        return int(m.group(1))
    raise RuntimeError(f"upload gave no file id: {str(got)[:200]}")


POST_MARK = "Post reviewed:"
REVIEW_MARK = "Copied from "


def is_ours(text):
    return (text or "").startswith((POST_MARK, REVIEW_MARK))


def post_text(reviewer, author, source_name):
    return (f"{POST_MARK} {author}'s post from {source_name}, attached. "
            f"Open it to read the post; {reviewer}'s review of it is the next comment.")


def comment_text(cm, reviewer, author, source_name):
    head = (f"{REVIEW_MARK}{reviewer}'s peer review of {author}'s post "
            f"({source_name}, {(cm.get('created_at') or '')[:10]}):")
    body = cm.get("comment") or ""
    notes = []
    if cm.get("attachments"):
        notes.append(f"[the original comment had {len(cm['attachments'])} file(s) attached, "
                     "not copied: see the rough draft]")
    if cm.get("media_comment"):
        notes.append("[the original was an audio/video comment, not copied: see the rough draft]")
    return "\n\n".join([head, body] + notes).strip()


def same(a, b):
    return re.sub(r"\s+", " ", a or "").strip() == re.sub(r"\s+", " ", b or "").strip()


def submit_one(base, token, course, target, reviewer, rows, name, source_name, there):
    """--submit: the posts become the reviewer's submission (SpeedGrader's main
    pane), then their review comments are copied. Needs Canvas to let you
    submit for a student."""
    path = f"/api/v1/courses/{course}/assignments/{target}/submissions"
    if not there.get("submitted"):
        ids = [upload_for(base, token, course, target, reviewer, att, for_submission=True)
               for r in rows for att in r["html"]]
        step(f"4/4 submit the posts for the reviewer (file ids {ids})")
        api(base, token, path, method="POST",
            data={"submission[submission_type]": "online_upload",
                  "submission[user_id]": reviewer, "submission[file_ids][]": ids})
        step("4/4 check the submission has the posts")
        sub, _ = api(base, token, f"{path}/{reviewer}")
        if not sub.get("attachments"):
            raise RuntimeError(f"Canvas accepted the submission but it has no files "
                               f"(file ids {ids}). Stopped before copying the review.")
    added = skipped = 0
    for r in rows:
        for cm in r["comments"]:
            text = comment_text(cm, name[reviewer], name[r["author"]], source_name)
            if any(same(text, t) for t, _ in there.get("comments", [])):
                skipped += 1
                continue
            step("4/4 copy a review comment")
            api(base, token, f"{path}/{reviewer}", method="PUT",
                data={"comment[text_comment]": text})
            added += 1
    return added, skipped


def apply_one(base, token, course, target, reviewer, rows, name, source_name, there):
    """For each post this reviewer reviewed: one comment with the post attached,
    then their review comments. Anything already there (same text) is skipped,
    so a re-run after a failure only fills in what's missing."""
    path = f"/api/v1/courses/{course}/assignments/{target}/submissions/{reviewer}"
    there = there.get("comments", [])
    added = skipped = 0
    for r in rows:
        rv, au = name[reviewer], name[r["author"]]
        text = post_text(rv, au, source_name)
        if any(same(text, t) and n for t, n in there):
            skipped += 1
        elif any(same(text, t) for t, _ in there):
            raise RuntimeError(f"the post comment for {au} is there but has no file attached. "
                               "Delete this student's copied comments in SpeedGrader and run again, "
                               "so the post comes first.")
        else:
            ids = [upload_for(base, token, course, target, reviewer, att) for att in r["html"]]
            step(f"4/4 post the comment with the post attached (file ids {ids})")
            api(base, token, path, method="PUT",
                data={"comment[text_comment]": text, "comment[file_ids][]": ids})
            # Canvas drops a file it won't attach without saying so: look.
            step("4/4 check the post is attached")
            sub, _ = api(base, token, path, {"include[]": "submission_comments"})
            mine = [cm for cm in sub.get("submission_comments") or []
                    if same(cm.get("comment"), text)]
            if not mine or not mine[-1].get("attachments"):
                raise RuntimeError(f"Canvas posted the comment but didn't attach the post "
                                   f"(file ids {ids}). Stopped before copying the review.")
            added += 1
        for cm in r["comments"]:
            text = comment_text(cm, rv, au, source_name)
            if any(same(text, t) for t, _ in there):
                skipped += 1
                continue
            step("4/4 copy a review comment")
            api(base, token, path, method="PUT", data={"comment[text_comment]": text})
            added += 1
    return added, skipped


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--course", required=True, help="Canvas course id")
    ap.add_argument("--from", dest="source", required=True,
                    help="the assignment students submitted to and reviewed on (the rough draft)")
    ap.add_argument("--to", dest="target",
                    help="the grading assignment the reviews are copied to")
    ap.add_argument("--show", action="store_true",
                    help="print the start of each comment that would be copied")
    ap.add_argument("--only", metavar="STUDENT",
                    help="limit to one reviewer: a Canvas user id, or a name or part of one")
    ap.add_argument("--apply", action="store_true",
                    help="actually copy (default is a dry run)")
    ap.add_argument("--submit", action="store_true",
                    help="submit the post AS the reviewer's submission (SpeedGrader's main pane) "
                         "instead of attaching it to a comment; needs permission to submit for students")
    args = ap.parse_args()

    base, token = os.environ.get("CANVAS_URL"), os.environ.get("CANVAS_TOKEN")
    if not base or not token:
        sys.exit("Set CANVAS_URL and CANVAS_TOKEN first (see the top of this file).")
    c, src = args.course, args.source

    try:
        course, _ = api(base, token, f"/api/v1/courses/{c}")
        asg, _ = api(base, token, f"/api/v1/courses/{c}/assignments/{src}")
    except urllib.error.HTTPError as e:
        sys.exit(f"Canvas said {e.code} {e.reason}. Check CANVAS_URL, the token, and the ids.")
    print(f"{course.get('name', c)}")
    print(f"Reviews from: {asg.get('name')} ({src})\n")

    students = api_list(base, token, f"/api/v1/courses/{c}/users",
                        {"enrollment_type[]": "student", "enrollment_state[]": "active"})
    name = {s["id"]: s.get("name") or str(s["id"]) for s in students}
    sort = {s["id"]: (s.get("sortable_name") or name[s["id"]]).lower() for s in students}
    period = fetch_sections(base, token, c)
    label = lambda u: f"{name.get(u, u)} ({period.get(u, '?')})"

    subs = {s["user_id"]: s for s in api_list(
        base, token, f"/api/v1/courses/{c}/assignments/{src}/submissions",
        {"include[]": "submission_comments"})}
    pairs = fetch_existing(base, token, c, src)      # (author, reviewer) -> peer review
    if not pairs:
        sys.exit("No peer reviews on that assignment. Is --from the rough draft the students reviewed on?")

    ready, no_review, no_post, inactive = [], [], [], []
    for (author, reviewer), pr in pairs.items():
        if reviewer not in name or author not in name:
            inactive.append((author, reviewer))
            continue
        sub = subs.get(author) or {}
        html, other = post_files(sub)
        mine = sorted((cm for cm in sub.get("submission_comments") or []
                       if cm.get("author_id") == reviewer),
                      key=lambda cm: cm.get("created_at") or "")
        row = {"author": author, "reviewer": reviewer, "html": html, "other": other,
               "comments": mine, "state": pr.get("workflow_state") or "assigned"}
        if not mine:
            no_review.append(row)
        elif not html:
            no_post.append(row)
        else:
            ready.append(row)

    if args.only:
        q = args.only.strip()
        hits = [u for u in name if str(u) == q] or \
               [u for u in name if q.lower() in name[u].lower()]
        if len(hits) != 1:
            sys.exit(f"--only {q!r} matches {len(hits)} students"
                     + (": " + ", ".join(name[u] for u in hits) if hits else "")
                     + ". Give more of the name, or the Canvas user id.")
        print(f"Only: {label(hits[0])}\n")
        keep = lambda rows: [r for r in rows if r["reviewer"] == hits[0]]
        ready, no_review, no_post = keep(ready), keep(no_review), keep(no_post)
        pairs = {k: v for k, v in pairs.items() if k[1] == hits[0]}

    by = lambda r: (sort.get(r["reviewer"], ""), sort.get(r["author"], ""))
    for rows in (ready, no_review, no_post):
        rows.sort(key=by)

    print(f"{len(pairs)} peer reviews assigned · {len(ready)} ready to copy · "
          f"{len(no_review)} with no review written · {len(no_post)} with no .html post\n")

    if ready:
        print("READY — " + ("the post submitted as the reviewer's, the review copied as comments"
                            if args.submit else
                            "the post attached to one comment, the review copied after it"))
        for r in ready:
            cross = "" if period.get(r["author"]) == period.get(r["reviewer"]) else "  ⇄"
            print(f"  {label(r['reviewer'])}  ←  {label(r['author'])}{cross}")
            files = ", ".join(f"{a.get('display_name')} ({(a.get('size') or 0) // 1024} KB)"
                              for a in r["html"])
            print(f"      post: {files}")
            if r["other"]:
                print(f"      also on the submission, not copied: "
                      f"{', '.join(a.get('display_name') or '?' for a in r['other'])}")
            texts = [cm.get("comment") or "" for cm in r["comments"]]
            atts = sum(len(cm.get("attachments") or []) for cm in r["comments"])
            media = sum(1 for cm in r["comments"] if cm.get("media_comment"))
            extra = (f", {atts} with a file" if atts else "") + (f", {media} audio/video" if media else "")
            print(f"      {len(texts)} comment(s), {sum(len(t) for t in texts)} chars{extra}")
            problems = min((check_comment(t, name[r["author"]]) for t in texts if t.strip()),
                           key=len, default=["no text"])
            for p in problems:
                print(f"      ! {p}")
            if args.show:
                for t in texts:
                    t = re.sub(r"\s+", " ", html_to_text(t) if "<" in t else t).strip()
                    print(f"        “{t[:110]}{'…' if len(t) > 110 else ''}”")
        print("  (⇄ = reviewer and author are in different periods)\n")

    if no_review:
        print("NO REVIEW WRITTEN — nothing to copy; these reviewers show as missing")
        for r in no_review:
            print(f"  {label(r['reviewer'])}  ←  {label(r['author'])}   [{r['state']}]")
        print()
    if no_post:
        print("REVIEWED, BUT THE POST ISN'T AN .html FILE — check these by hand")
        for r in no_post:
            got = ", ".join(a.get("display_name") or "?" for a in r["other"]) or "no files"
            print(f"  {label(r['reviewer'])}  ←  {label(r['author'])}   ({got})")
        print()
    if inactive:
        print(f"{len(inactive)} peer review(s) involve a student no longer active — skipped.\n")

    many = {}
    for r in ready:
        many[r["reviewer"]] = many.get(r["reviewer"], 0) + 1
    many = {u: n for u, n in many.items() if n > 1}
    if many:
        print("Reviewed more than one post (all their files go into one submission):")
        for u, n in sorted(many.items(), key=lambda x: sort.get(x[0], "")):
            print(f"  {label(u)}: {n} posts")
        print()

    if not args.target:
        if args.apply:
            sys.exit("--apply needs --to, the grading assignment to copy into.")
        print("(Pass --to with the grading assignment's id to check that it's set up.)\n")
        print("Dry run — nothing in Canvas was changed.")
        return 0

    ok, there = check_target(base, token, c, args.target, {r["reviewer"] for r in ready}, name,
                             submit=args.submit)
    print()
    if not args.apply:
        print("Dry run — nothing in Canvas was changed. Re-run with --apply to copy"
              + (" (try --only one student first)." if not args.only else "."))
        return 0
    if not ok:
        sys.exit("Not copying: fix the items marked ! on the grading assignment first.")

    todo = {}
    for r in ready:
        todo.setdefault(r["reviewer"], []).append(r)
    if not todo:
        print("Nothing to copy.")
        return 0

    print(f"Copying for {len(todo)} reviewer(s)…")
    done, failed = 0, 0
    for u in sorted(todo, key=lambda u: sort.get(u, "")):
        try:
            added, skipped = (submit_one if args.submit else apply_one)(
                base, token, c, args.target, u, todo[u], name, asg.get("name") or src,
                there.get(u, {}))
            print(f"  ok  {label(u)}: {added} comment(s) added"
                  + (f", {skipped} already there" if skipped else ""))
            done += 1
        except (urllib.error.HTTPError, urllib.error.URLError, RuntimeError, KeyError) as e:
            detail = ""
            if isinstance(e, urllib.error.HTTPError):
                try:
                    detail = " " + e.read().decode()[:300]
                except Exception:
                    pass
            print(f"   !  {label(u)}: {e}{detail}")
            print(f"      failed at step {STEP}")
            failed += 1
            if done == 0 and failed == 1 and len(todo) > 1:
                sys.exit("The first one failed, so I stopped before the rest. Send me the line above.")
    print(f"\nCopied for {done} of {len(todo)}." + (f" {failed} failed." if failed else ""))
    if args.only and done:
        print("Open the grading assignment in SpeedGrader on that student: the post should be\n"
              "attached to the first comment, with the review in the next one.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
