#!/usr/bin/env python3
"""Assign Canvas peer reviews from pairings.json (produced by pair.html).

Runs on your machine against your Canvas course. Student names and ids stay
between this script and Canvas -- nothing is sent anywhere else.

Why the split: pair.html does the pairing in the browser without needing a
roster, because every post carries its own rotation/period. Turning a name into
a Canvas user id is the one step that needs the authoritative roster, so it
happens here, where the roster actually lives, instead of being guessed at from
a download filename.

Usage
-----
    export CANVAS_URL=https://yourdistrict.instructure.com
    export CANVAS_TOKEN=...                 # Account -> Settings -> New Access Token

    # see what it would do -- this is the default, nothing is written
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678

    # check the token, course and assignment setup first
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678 --check

    # actually assign them
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678 --apply

    # if --apply returns 404s, find out why against one real pair
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678 --probe

    # put it back: preview what would be removed, then remove it
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678 --undo
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678 --undo --apply

    # who has finished their peer review, and which comments don't look like
    # they came from the generator -- writes peer-review-status.json for pair.html
    python3 tools/assign_peer_reviews.py --course 1234 --assignment 5678 --status
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678 --status

    # reviews also handed in on a second assignment (as the reviewer's own
    # submission) count too
    python3 tools/assign_peer_reviews.py pairings.json --course 1234 --assignment 5678 --also 9012 --status

    # a second round (late submitters) lives in its own file; pass both
    python3 tools/assign_peer_reviews.py pairings.json pairings-late.json --course 1234 --assignment 5678 --status

Assigning is idempotent: anything already assigned is left alone, so running it
twice is a no-op and a re-run after a partial failure only fills the gaps.

A pairing that would give a student a SECOND review -- they already review, or
are already reviewed by, someone from an earlier pairing file -- is listed and
skipped, so pairing a late batch can't double up anyone paired the first time.
--allow-second assigns it anyway.

--undo removes exactly the pairings in the file you give it, so peer reviews
assigned by hand outside it are untouched. A review the reviewer has already
completed is kept, because removing it would throw away feedback they wrote;
--force overrides that.

The assignment must have peer reviews turned ON (Edit assignment -> Require Peer
Reviews -> Manually Assign). Leave it on manual: letting Canvas assign
automatically would ignore rotations and periods entirely.

Peer reviews attach to a submission on that same assignment, so this has to be
the assignment the students actually submitted to -- a separate "peer review"
assignment has nothing to point at and every call 404s.

Note on addressing: the Canvas docs say the :submission_id in the peer-review
paths is the student's user id. That isn't true everywhere -- our instance 404s
on user ids and accepts the submission's own id -- so the submission ids are
looked up and used. --probe shows which form a given instance wants.

Students are matched by their 6-digit Canvas student ID, which posts carry once
the student has entered it on the hub. Posts made before that fall back to
matching on the name they typed, which doesn't always match Canvas -- anything
that can't be matched confidently is listed for you to fix rather than guessed
at.

Run --check first to confirm the token works and the assignment is set up right.
"""
import argparse, json, os, re, sys, unicodedata
import urllib.error, urllib.parse, urllib.request

TIMEOUT = 30


# ---- Canvas -----------------------------------------------------------------
def api(base, token, path, params=None, method="GET", data=None):
    url = base.rstrip("/") + path
    if params:
        url += "?" + urllib.parse.urlencode(params, doseq=True)
    body = urllib.parse.urlencode(data, doseq=True).encode() if data else None  # doseq: lists as a[]=1&a[]=2
    req = urllib.request.Request(url, data=body, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        payload = json.loads(r.read() or "null")
        return payload, r.headers.get("Link", "")


def api_list(base, token, path, params=None):
    """GET every page of a paginated Canvas collection."""
    out, params = [], dict(params or {}, per_page=100)
    page = 1
    while True:
        items, link = api(base, token, path, dict(params, page=page))
        if not items:
            break
        out.extend(items)
        if 'rel="next"' not in link:
            break
        page += 1
    return out


# ---- name matching ----------------------------------------------------------
def norm(s):
    """Fold case, accents and punctuation so 'J. O'Brien-Smith' == 'jobriensmith'."""
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", s.lower())


def name_keys(student):
    """The forms a Canvas student might be findable under."""
    keys = set()
    for field in ("name", "short_name", "sortable_name"):
        v = student.get(field)
        if not v:
            continue
        keys.add(norm(v))
        if "," in v:                                  # "Lovelace, Ada" -> "Ada Lovelace"
            last, _, first = v.partition(",")
            keys.add(norm(first + last))
    return keys


def build_index(students):
    """Three lookups: student number, Canvas user id, and name."""
    by_sid, by_uid, by_name = {}, {}, {}
    for s in students:
        # Canvas exposes the student number as sis_user_id when the token may
        # read SIS data, and otherwise often as login_id.
        for field in ("sis_user_id", "login_id", "integration_id"):
            v = str(s.get(field) or "").strip()
            if re.fullmatch(r"\d{6}", v):
                by_sid.setdefault(v, set()).add(s["id"])
        by_uid.setdefault(str(s["id"]), set()).add(s["id"])
        for k in name_keys(s):
            # a name shared by two students is ambiguous, so remember that
            by_name.setdefault(k, set()).add(s["id"])
    return by_sid, by_uid, by_name


def pick(hits, what):
    if not hits:
        return None, f"no Canvas student with that {what}"
    if len(hits) > 1:
        return None, f"{what} matches {len(hits)} students in Canvas"
    return next(iter(hits)), None


def resolve(entry, role, idx):
    """Work through every signal we have, most reliable first.

    The strong ones all come from Canvas itself -- the student number, and the
    ids and name Canvas wrote into the download filename -- so they match the
    roster exactly. The name a student typed into the generator is the last
    resort, because that's the one that drifts.

    Returns (canvas_user_id, problem_or_None, how_it_matched).
    """
    by_sid, by_uid, by_name = idx
    tried = []

    sid = str(entry.get(role + "Sid") or "").strip()
    if sid:
        who, why = pick(by_sid.get(sid), "student ID")
        if who:
            return who, None, "student ID"
        tried.append(f"ID {sid}: {why}")

    # Which number Canvas puts where isn't documented, so try each as both.
    for n in entry.get(role + "Ids") or []:
        n = str(n).strip()
        who, _ = pick(by_uid.get(n), "Canvas id")
        if who:
            return who, None, "Canvas id in filename"
        who, _ = pick(by_sid.get(n), "student number")
        if who:
            return who, None, "student number in filename"

    # Canvas builds this from its own sortable_name, so it matches exactly.
    key = (entry.get(role + "NameKey") or "").strip()
    if key:
        who, why = pick(by_name.get(norm(key)), "name from the filename")
        if who:
            return who, None, "name in filename"
        tried.append(f"filename name '{key}': {why}")

    name = entry.get(role) or ""
    if name:
        who, why = pick(by_name.get(norm(name)), "name")
        if who:
            return who, None, "name typed in the post"
        tried.append(f"typed name '{name}': {why}")

    return None, "; ".join(tried) or "nothing to match on", None


def apply_aliases(aliases, idx, students):
    """Fold a hand-written name -> id map into the name index.

    For the handful of students whose typed name matches nothing. Keeping it in
    its own file means the fix is reusable next cycle instead of a one-off edit
    to pairings.json.
    """
    by_sid, by_uid, by_name = idx
    known = {s["id"] for s in students}
    used = 0
    for name, target in aliases.items():
        key = str(target).strip()
        who = None
        if key in by_uid:
            who = next(iter(by_uid[key]))
        elif key in by_sid and len(by_sid[key]) == 1:
            who = next(iter(by_sid[key]))
        if who is None or who not in known:
            print(f"  ! alias {name!r} -> {target}: no such student in this course")
            continue
        by_name[norm(name)] = {who}
        used += 1
    return used


# ---- addressing a submission ------------------------------------------------
# The Canvas docs say the :submission_id in the peer-review paths is "the id of
# the student in the course". That is NOT true on every instance -- ours returns
# 404 for every student when addressed by user id, and accepts the submission's
# own id. (--probe establishes which one an instance wants.)
#
# So we look the submission ids up and use those, falling back to the user id
# for anyone we can't find one for.
def fetch_submission_ids(base, token, course, assignment):
    """{student user id: submission id} for the assignment."""
    out = {}
    try:
        for s in api_list(base, token,
                          f"/api/v1/courses/{course}/assignments/{assignment}/submissions"):
            if s.get("user_id") and s.get("id"):
                out[s["user_id"]] = s["id"]
    except urllib.error.HTTPError as e:
        print(f"  ! Couldn't list submissions ({e.code} {e.reason}); falling back to user ids.")
    return out


# ---- what's already there ---------------------------------------------------
def fetch_existing(base, token, course, assignment):
    """Every peer review already on the assignment, keyed (owner, assessor).

    owner is the student whose submission is reviewed; assessor is the reviewer.
    Having this makes assigning idempotent and makes undo precise -- it only
    removes pairs that are actually there, and never touches a review somebody
    assigned by hand that isn't in our pairing file.
    """
    out = {}
    try:
        for pr in api_list(base, token,
                           f"/api/v1/courses/{course}/assignments/{assignment}/peer_reviews"):
            owner, assessor = pr.get("user_id"), pr.get("assessor_id")
            if owner and assessor:
                out[(owner, assessor)] = pr
    except urllib.error.HTTPError as e:
        print(f"  ! Couldn't read the existing peer reviews ({e.code} {e.reason}).")
        print("    Carrying on, but assigning may duplicate what's already there.")
    return out


def post_error(e):
    try:
        return " " + e.read().decode()[:200]
    except Exception:
        return ""


# ---- preflight --------------------------------------------------------------
def preflight(base, token, course, assignment):
    """Confirm the token, course and assignment are usable before touching anything."""
    ok = True
    try:
        me, _ = api(base, token, "/api/v1/users/self")
        print(f"Token works — signed in as {me.get('name','?')}")
    except urllib.error.HTTPError as e:
        sys.exit(f"Token rejected ({e.code} {e.reason}). Check CANVAS_URL and CANVAS_TOKEN.")

    try:
        c, _ = api(base, token, f"/api/v1/courses/{course}")
        print(f"Course {course}: {c.get('name','?')}")
    except urllib.error.HTTPError as e:
        sys.exit(f"Can't read course {course} ({e.code} {e.reason}).")

    try:
        a, _ = api(base, token, f"/api/v1/courses/{course}/assignments/{assignment}")
    except urllib.error.HTTPError as e:
        sys.exit(f"Can't read assignment {assignment} ({e.code} {e.reason}).")
    print(f"Assignment {assignment}: {a.get('name','?')}")

    if a.get("published") is False:
        print("  ! Not published. Students can't see it and it may reject API writes.")
        ok = False
    else:
        print("  Published ✓")

    if not a.get("peer_reviews"):
        print("  ! Peer reviews are OFF for this assignment.")
        print("    Edit the assignment -> tick 'Require Peer Reviews'.")
        ok = False
    elif a.get("automatic_peer_reviews"):
        print("  ! Peer reviews are set to assign AUTOMATICALLY.")
        print("    Canvas would ignore rotations and periods. Switch it to 'Manually Assign'.")
        ok = False
    else:
        print("  Peer reviews: on, manually assigned ✓")

    students = api_list(base, token, f"/api/v1/courses/{course}/users",
                        {"enrollment_type[]": "student", "enrollment_state[]": "active"})
    by_sid = build_index(students)[0]
    print(f"Roster: {len(students)} active students, {len(by_sid)} with a 6-digit ID")
    if students and not by_sid:
        print("  ! No student IDs visible. The token may lack permission to read SIS data,")
        print("    so pairings will have to be matched by name. That still works.")

    # A peer review points at a submission ON THIS ASSIGNMENT. If students
    # submitted their work somewhere else, there is nothing here to review and
    # every assignment call 404s -- which is the failure this exists to catch.
    try:
        subs = api_list(base, token,
                        f"/api/v1/courses/{course}/assignments/{assignment}/submissions")
    except urllib.error.HTTPError as e:
        print(f"  ! Can't list submissions ({e.code} {e.reason}).")
        subs = []
    real = [s for s in subs if s.get("workflow_state") not in (None, "unsubmitted")]
    print(f"Submissions on this assignment: {len(real)} submitted, {len(subs)} records total")
    if not real:
        print("  ! Nobody has submitted to THIS assignment.")
        print("    Canvas attaches a peer review to a submission on the same assignment,")
        print("    so there is nothing here to review and every call will 404.")
        print("    Turn peer review on for the assignment the students actually submitted")
        print("    to, and use that assignment id.")
        ok = False

    print("\nReady." if ok else "\nFix the items marked ! before running with --apply.")
    return 0 if ok else 1


# ---- status: who finished, and does the comment look like ours -------------
# Canvas marks a peer review complete the moment the reviewer leaves ANY comment
# on the author's submission, so "complete" alone says nothing about whether it
# was a real review. These are the markers our composers always write. Matched
# as substrings, not whole lines, so a paste that lost its line breaks still
# passes. Two formats share the header:
#   - the grader's peer mode (formatPeerComment in grade-unit.html), current;
#   - the generator's old peer mode (buildReviewComment, since removed from
#     unit.html), still recognized so --status works on past assignments.
HEADER = re.compile(r"Peer review of (.+?)['’]s\s.*?post", re.S)
GRADER_MARK = "Peer score:"
GRADER_SECTIONS = (("PROJECT UPDATE", "project update scores"),
                   ("REFLECTION", "reflection scores"),
                   ("FILE MANAGEMENT", "file management scores"))
SECTIONS = (("PROJECT UPDATE", "project update feedback"),
            ("REFLECTION", "reflection feedback"),
            ("RUBRIC FEEDBACK", "rubric feedback"))


def first_name_overlap(typed, canvas_name):
    """True when a name typed in the post plausibly belongs to the Canvas student.

    Typed names drift ("Ada L.", "ada lovelace", a nickname), so this only asks
    whether any word of one appears in the other -- loose on purpose. It exists
    to catch a review pasted onto the wrong submission, not to police spelling.
    """
    words = lambda s: {norm(w) for w in re.split(r"[\s,]+", s or "") if len(norm(w)) > 1}
    a, b = words(typed), words(canvas_name)
    return not a or not b or bool(a & b)


def check_comment(text, author_name):
    """Reasons a comment doesn't look like our tools made it ([] = looks right)."""
    text = (text or "").strip()
    head = HEADER.match(text)
    if not head:
        return ["doesn't start with the “Peer review of …” header"]
    sections = GRADER_SECTIONS if GRADER_MARK in text else SECTIONS
    problems = [f"no {what}" for marker, what in sections if marker not in text]
    if not first_name_overlap(head.group(1), author_name):
        problems.append(f"header names “{head.group(1).strip()}”, not {author_name} "
                        "— review pasted on the wrong submission?")
    return problems


def html_to_text(s):
    """A Canvas text-entry body is HTML; get back the plain text that was pasted."""
    if not s:
        return ""
    s = re.sub(r"(?i)<br\s*/?>|</p>|</div>|</li>", "\n", s)
    s = re.sub(r"<[^>]+>", "", s)
    s = __import__("html").unescape(s).replace("\xa0", " ")
    return re.sub(r"\n{3,}", "\n\n", s).strip()


def do_status(base, token, args, plan):
    """Report every peer review on the assignment and write it out for pair.html.

    plan, when a pairings.json was given, maps (author id, reviewer id) to that
    pairing's schedule label, so the report can group by rotation/period and
    point out pairings that were planned but never assigned.
    """
    c, a = args.course, args.assignment
    course, _ = api(base, token, f"/api/v1/courses/{c}")
    asg, _ = api(base, token, f"/api/v1/courses/{c}/assignments/{a}")
    students = api_list(base, token, f"/api/v1/courses/{c}/users",
                        {"enrollment_type[]": "student", "enrollment_state[]": "active"})
    name = {s["id"]: s.get("name") or str(s["id"]) for s in students}
    sortable = {s["id"]: s.get("sortable_name") or name[s["id"]] for s in students}

    # Comments live on the author's submission; the peer review object only says
    # who is meant to review whom and whether Canvas considers it done.
    subs = api_list(base, token, f"/api/v1/courses/{c}/assignments/{a}/submissions",
                    {"include[]": "submission_comments"})
    comments = {}                                   # (author, commenter) -> [comment]
    for sub in subs:
        for cm in sub.get("submission_comments") or []:
            comments.setdefault((sub.get("user_id"), cm.get("author_id")), []).append(
                {"text": cm.get("comment") or "", "at": cm.get("created_at"),
                 "files": len(cm.get("attachments") or []), "where": str(a)})
    existing = fetch_existing(base, token, c, a)

    # A review can also be handed in on a separate assignment, as the reviewer's
    # OWN submission: their partner's post attached, the review in the text box
    # or in a comment they left on it. Who they were reviewing still comes from
    # the peer reviews on the main assignment.
    also = {}                                       # reviewer -> [comment-shaped dict]
    also_names = {}
    for b in args.also or []:
        bsg, _ = api(base, token, f"/api/v1/courses/{c}/assignments/{b}")
        also_names[str(b)] = bsg.get("name") or str(b)
        for sub in api_list(base, token, f"/api/v1/courses/{c}/assignments/{b}/submissions",
                            {"include[]": "submission_comments"}):
            who = sub.get("user_id")
            if sub.get("workflow_state") in (None, "unsubmitted") and not sub.get("submission_comments"):
                continue
            files = len(sub.get("attachments") or [])
            body = html_to_text(sub.get("body"))
            if body:
                also.setdefault(who, []).append(
                    {"text": body, "at": sub.get("submitted_at"), "files": files, "where": str(b)})
            for cm in sub.get("submission_comments") or []:
                if cm.get("author_id") == who:      # the reviewer's own words, not a teacher's
                    also.setdefault(who, []).append(
                        {"text": cm.get("comment") or "", "at": cm.get("created_at"),
                         "files": files, "where": str(b)})
            if files and not any(x["where"] == str(b) for x in also.get(who, [])):
                also.setdefault(who, []).append(
                    {"text": "", "at": sub.get("submitted_at"), "files": files, "where": str(b)})

    rows = []
    for (author, reviewer), pr in existing.items():
        mine = sorted(comments.get((author, reviewer), []) + also.get(reviewer, []),
                      key=lambda m: m.get("at") or "")
        texts = [m["text"] for m in mine if m["text"].strip()]
        if not texts:
            verdict, problems = "missing", (
                ["left an attachment but no review text"] if mine else
                ["Canvas says complete but there's no comment"]
                if pr.get("workflow_state") == "completed" else [])
        else:
            # A reviewer who commented twice ("oops, here's the real one") gets
            # credit for whichever comment is closest to the generator's. The
            # header check also catches a review of someone other than their
            # assigned partner.
            problems = min((check_comment(t, name.get(author, "")) for t in texts), key=len)
            verdict = "flag" if problems else "ok"
        rows.append({
            "reviewer": name.get(reviewer, str(reviewer)), "reviewerId": reviewer,
            "reviewerSort": sortable.get(reviewer, str(reviewer)),
            "author": name.get(author, str(author)), "authorId": author,
            "authorSort": sortable.get(author, str(author)),
            "schedule": plan.get((author, reviewer), ""),
            "state": pr.get("workflow_state") or "assigned",
            "verdict": verdict, "problems": problems,
            "comments": mine,
        })

    # Two reviewers handing in the same text is worth a look whatever its format.
    seen = {}
    for r in rows:
        for cm in r["comments"]:
            key = re.sub(r"\s+", " ", cm["text"]).strip().lower()
            if len(key) > 40:
                seen.setdefault(key, {})[id(r)] = r
    for same in seen.values():
        same = list(same.values())
        if len({r["reviewerId"] for r in same}) > 1:
            for r in same:
                others = sorted({o["reviewer"] for o in same if o["reviewerId"] != r["reviewerId"]})
                note = "same text as " + ", ".join(others)
                if note not in r["problems"]:
                    r["problems"].append(note)
                if r["verdict"] == "ok":
                    r["verdict"] = "flag"

    rows.sort(key=lambda r: (r["reviewerSort"].lower(), r["author"].lower()))
    assigned_to = {r["reviewerId"] for r in rows}
    unassigned = sorted((s for s in students if s["id"] not in assigned_to),
                        key=lambda s: sortable[s["id"]].lower())
    never = sorted(f"{name.get(rv, rv)} → {name.get(au, au)}"
                   for (au, rv) in plan if (au, rv) not in existing)
    count = lambda v: sum(1 for r in rows if r["verdict"] == v)

    print(f"{course.get('name', c)} · {asg.get('name', a)}")
    for b, bname in also_names.items():
        print(f"  also reading reviews handed in on {bname} ({b})")
    print(f"{len(rows)} peer reviews assigned: {count('ok')} done, "
          f"{count('flag')} flagged, {count('missing')} not done")
    if also_names:
        def used(r):                                # where the review that counted lives
            good = [m for m in r["comments"] if m["text"].strip()]
            best = min(good, key=lambda m: len(check_comment(m["text"], r["author"])))
            return best["where"]
        done = [r for r in rows if r["verdict"] != "missing"]
        for w in [str(a)] + list(also_names):
            n = sum(1 for r in done if used(r) == w)
            print(f"  {n} found on {also_names.get(w, asg.get('name', a))}")
    print()
    for v, title in (("flag", "FLAGGED — commented, but check it"),
                     ("missing", "NOT DONE"), ("ok", "DONE")):
        group = [r for r in rows if r["verdict"] == v]
        if not group:
            continue
        print(title)
        for r in group:
            print(f"  {r['reviewer']} → {r['author']}")
            for p in r["problems"]:
                print(f"      ! {p}")
        print()
    if unassigned:
        print(f"{len(unassigned)} active student(s) have no peer review to do:")
        for s in unassigned:
            print(f"  {name[s['id']]}")
        print()
    if never:
        print(f"{len(never)} pairing(s) in {args.pairings} were never assigned:")
        for n in never:
            print(f"  {n}")
        print()

    out = {
        "kind": "peer-review-status",
        "generated": __import__("datetime").datetime.now().astimezone().isoformat(timespec="seconds"),
        "course": {"id": c, "name": course.get("name")},
        "assignment": {"id": a, "name": asg.get("name")},
        "also": [{"id": b, "name": n} for b, n in also_names.items()],
        "canvas": base.rstrip("/"),
        "reviews": rows,
        "unassigned": [name[s["id"]] for s in unassigned],
        "unassignedStudents": [{"id": s["id"], "name": name[s["id"]], "sort": sortable[s["id"]],
                                "sid": next((str(s.get(f)) for f in ("sis_user_id", "login_id")
                                             if re.fullmatch(r"\d{6}", str(s.get(f) or ""))), "")}
                               for s in unassigned],
        "students": {str(s["id"]): next((str(s.get(f)) for f in ("sis_user_id", "login_id")
                                         if re.fullmatch(r"\d{6}", str(s.get(f) or ""))), "")
                     for s in students},
        "neverAssigned": never,
        # who handed in a post on the main assignment, so the mentor sheet can
        # flag students with nothing to review rather than a missing review
        # (submitted_at, not workflow_state: a graded 0 or "missing" turns an
        # empty submission "graded" too)
        "submitted": sorted(sub["user_id"] for sub in subs
                            if sub.get("submitted_at") or sub.get("submission_type")),
    }
    with open(args.out, "w") as f:
        json.dump(out, f, indent=2, ensure_ascii=False)
    print(f"Wrote {args.out} — drop it on pair.html under “Check completion”.")
    return 0


# ---- main -------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description="Assign Canvas peer reviews from pairings.json")
    ap.add_argument("pairings", nargs="*", help="pairings.json exported from pair.html (not needed with --check or "
                    "--status); give several, e.g. a late round, and their reviews are combined")
    ap.add_argument("--course", required=True, help="Canvas course id")
    ap.add_argument("--assignment", required=True, help="Canvas assignment id")
    ap.add_argument("--apply", action="store_true",
                    help="actually write the change (default is a dry run)")
    ap.add_argument("--undo", action="store_true",
                    help="remove the peer reviews in this file instead of assigning them")
    ap.add_argument("--force", action="store_true",
                    help="with --undo, also remove reviews a student has already completed")
    ap.add_argument("--allow-second", action="store_true",
                    help="assign a pairing even when the reviewer already reviews someone, or the "
                         "author is already reviewed, from an earlier pairing (skipped by default)")
    ap.add_argument("--probe", action="store_true",
                    help="diagnose a single pair against Canvas and report exactly what it says")
    ap.add_argument("--check", action="store_true",
                    help="check the token, course and assignment setup, then stop")
    ap.add_argument("--status", action="store_true",
                    help="report who has completed their peer review and flag comments that "
                         "don't look like the generator's; pairings.json is optional")
    ap.add_argument("--also", metavar="ASSIGNMENT", action="append",
                    help="with --status, also count reviews handed in on this assignment as "
                         "the reviewer's own submission (text box or their own comment); "
                         "repeatable")
    ap.add_argument("--out", default="peer-review-status.json",
                    help="where --status writes its report (default: %(default)s)")
    ap.add_argument("--aliases", metavar="FILE",
                    help='JSON of fixes for students who still cannot be matched, '
                         'e.g. {"katie johnson": 48211, "jo smith": "100007"} — '
                         'the value is a Canvas user id or a 6-digit student number')
    args = ap.parse_args()

    base, token = os.environ.get("CANVAS_URL"), os.environ.get("CANVAS_TOKEN")
    if not base or not token:
        sys.exit("Set CANVAS_URL and CANVAS_TOKEN first (see the docstring at the top of this file).")

    if args.check:
        return preflight(base, token, args.course, args.assignment)
    if args.status and not args.pairings:
        return do_status(base, token, args, {})
    if not args.pairings:
        sys.exit("Give me a pairings.json (or run --check or --status on their own).")

    reviews = []
    for path in args.pairings:
        rs = json.load(open(path)).get("reviews") or []
        if not rs:
            sys.exit(f"{path} has no reviews in it.")
        if len(args.pairings) > 1:
            print(f"{path}: {len(rs)} reviews")
        reviews += rs
    args.pairings = " + ".join(args.pairings)       # for the messages below

    # What identity does this file actually carry? If it has nothing from the
    # Canvas filename, every student will fall through to the name they typed,
    # which is the case this is all meant to avoid -- so say so before the run
    # rather than leaving it to be inferred from the summary afterwards.
    have = {k: sum(1 for r in reviews for role in ("reviewer", "author") if r.get(role + k))
            for k in ("Sid", "Ids", "NameKey")}
    slots = len(reviews) * 2
    print(f"{args.pairings}: {len(reviews)} reviews")
    print(f"  student IDs      {have['Sid']}/{slots}")
    print(f"  filename ids     {have['Ids']}/{slots}")
    print(f"  filename names   {have['NameKey']}/{slots}")
    if not have["Ids"] and not have["NameKey"]:
        print()
        print("  ! Nothing from the Canvas download filename is in this file, so every")
        print("    student can only be matched on the name they typed into the generator.")
        print("    That's what the filename ids are for. Re-export pairings.json from")
        print("    pair.html (it reads the ids out of the filenames) and run again.")
    print()

    print(f"Fetching the roster for course {args.course}…")
    try:
        students = api_list(base, token, f"/api/v1/courses/{args.course}/users",
                            {"enrollment_type[]": "student", "enrollment_state[]": "active"})
    except urllib.error.HTTPError as e:
        sys.exit(f"Canvas said {e.code} {e.reason}. Check CANVAS_URL, the token, and the course id.")
    idx = build_index(students)
    if args.aliases:
        n = apply_aliases(json.load(open(args.aliases)), idx, students)
        print(f"  {n} alias(es) applied from {args.aliases}")
    by_sid = idx[0]
    print(f"  {len(students)} active students, {len(by_sid)} with a 6-digit ID\n")

    # Names for the printout come from Canvas, not from the pairing file.
    label = {s["id"]: s.get("name") or s["id"] for s in students}

    planned, problems, how = [], [], {}
    for r in reviews:
        reviewer_id, why_r, via_r = resolve(r, "reviewer", idx)
        author_id, why_a, via_a = resolve(r, "author", idx)
        for who_id, why, via in ((reviewer_id, why_r, via_r), (author_id, why_a, via_a)):
            if why:
                problems.append(why)
            elif via:
                how[via] = how.get(via, 0) + 1
        if reviewer_id and author_id:
            if reviewer_id == author_id:
                problems.append(f"{label.get(reviewer_id, reviewer_id)} would review their own post — skipped")
            elif any(p[1:] == (reviewer_id, author_id) for p in planned):
                problems.append(f"{label.get(reviewer_id, reviewer_id)} → {label.get(author_id, author_id)} "
                                "is in more than one pairing file — counted once")
            else:
                planned.append((r, reviewer_id, author_id))

    for r, reviewer_id, author_id in planned:
        print(f"  {r.get('schedule',''):<22} {label[reviewer_id]} → {label[author_id]}")

    if how:
        print("\nMatched by: " + ", ".join(f"{v}× {k}" for k, v in sorted(how.items(), key=lambda x: -x[1])))

    if problems:
        print(f"\n{len(set(problems))} couldn't be matched:")
        for p in sorted(set(problems)):
            print(f"  ! {p}")
        print("  (fix it in Canvas or in pairings.json, then run again)")

    print(f"\n{len(planned)} review(s) resolved, {len(reviews) - len(planned)} skipped.")

    if args.status:
        print()
        return do_status(base, token, args,
                         {(au, rv): r.get("schedule", "") for r, rv, au in planned})

    existing = fetch_existing(base, token, args.course, args.assignment)
    print(f"Already on the assignment: {len(existing)} peer review(s)")

    sub_ids = fetch_submission_ids(base, token, args.course, args.assignment)
    authors = {p[2] for p in planned}
    missing = authors - set(sub_ids)
    print(f"Submission ids found for {len(authors & set(sub_ids))} of {len(authors)} authors")
    if missing:
        print(f"  ! {len(missing)} will be addressed by user id instead and may 404:")
        for uid in sorted(missing):
            print(f"      {label.get(uid, uid)}")

    # The URL names the submission being reviewed; user_id in the body names the
    # reviewer. Same shape for POST and DELETE.
    def path_for(author_id):
        return (f"/api/v1/courses/{args.course}/assignments/{args.assignment}"
                f"/submissions/{sub_ids.get(author_id, author_id)}/peer_reviews")

    if args.probe:
        return do_probe(base, token, planned, label, args)
    if args.undo:
        return do_undo(base, token, planned, existing, label, path_for, args)
    return do_apply(base, token, planned, existing, label, path_for, args)


def do_probe(base, token, planned, label, args):
    """Work out why a POST 404s, using one real pair, on this Canvas instance.

    --check confirms the assignment is set up correctly and the dry run confirms
    the pairing resolves, so a 404 at the POST means Canvas disagrees about the
    URL itself. The documented form addresses the submission by the STUDENT's
    user id; some instances want the submission's own id. This tries both and
    says which one works, cleaning up after itself either way.
    """
    if not planned:
        print("Nothing resolved, so there's nothing to probe.")
        return 1
    r, reviewer_id, author_id = planned[0]
    c, a = args.course, args.assignment
    print(f"\nProbing one pair: {label[reviewer_id]} reviews {label[author_id]}")
    print(f"  reviewer user id {reviewer_id} · author user id {author_id}\n")

    def show(desc, path, method="GET", data=None):
        try:
            body, _ = api(base, token, path, method=method, data=data)
            print(f"  OK   {method} {path}" + (f"  {data}" if data else ""))
            return body
        except urllib.error.HTTPError as e:
            print(f"  {e.code}  {method} {path}" + (f"  {data}" if data else "") + post_error(e))
            return None

    asg = show("assignment", f"/api/v1/courses/{c}/assignments/{a}")
    if asg:
        flags = {k: asg.get(k) for k in
                 ("published", "peer_reviews", "automatic_peer_reviews", "anonymous_peer_reviews",
                  "group_category_id", "moderated_grading", "submission_types",
                  "anonymous_grading", "workflow_state")}
        print("\n  assignment flags:")
        for k, v in flags.items():
            print(f"    {k:<24} {v}")
        if asg.get("group_category_id"):
            print("\n  ! This is a GROUP assignment. Group members have their own submission")
            print("    ids and peer review behaves differently; that alone can cause the 404.")
        print()

    sub_obj = show("submission", f"/api/v1/courses/{c}/assignments/{a}/submissions/{author_id}")
    if sub_obj:
        print(f"    workflow_state = {sub_obj.get('workflow_state')}   submission id = {sub_obj.get('id')}")
        if sub_obj.get("workflow_state") in (None, "unsubmitted"):
            print("    ! This student has not submitted, so there is nothing to review.")
    print()

    show("existing peer reviews for that submission",
         f"/api/v1/courses/{c}/assignments/{a}/submissions/{author_id}/peer_reviews")
    print()

    print("  Trying to create the peer review with the student's user id in the URL")
    print("  (what the Canvas docs describe):")
    made = show("create by user id",
                f"/api/v1/courses/{c}/assignments/{a}/submissions/{author_id}/peer_reviews",
                method="POST", data={"user_id": reviewer_id})
    which = None
    if made is not None:
        which = ("user id", author_id)
    elif sub_obj and sub_obj.get("id"):
        print("\n  Retrying with the submission's own id in the URL instead:")
        made = show("create by submission id",
                    f"/api/v1/courses/{c}/assignments/{a}/submissions/{sub_obj['id']}/peer_reviews",
                    method="POST", data={"user_id": reviewer_id})
        if made is not None:
            which = ("submission id", sub_obj["id"])

    if which:
        kind, ident = which
        print(f"\n  => This instance wants the {kind} ({ident}) in the URL.")
        print("     Cleaning up the one review this probe just created…")
        show("cleanup",
             f"/api/v1/courses/{c}/assignments/{a}/submissions/{ident}/peer_reviews",
             method="DELETE", data={"user_id": reviewer_id})
        print(f"     Normal runs resolve submission ids up front, so they use the"
              f" {'submission id' if kind != 'user id' else 'user id'} too.")
    else:
        print("\n  => Neither form worked. The output above shows which GETs resolved:")
        print("     if the submission GET also 404s, the students' work is on a different")
        print("     assignment than --assignment points at. If the submission GET is fine")
        print("     but both POSTs 404, send me this output.")
    return 0


def doubled_up(todo, planned, existing, label):
    """Pairs in todo that would give a student a second review to write or receive.

    Only peer reviews already on the assignment that are NOT in this file count:
    the file's own pairs are the plan, so re-running it, or a trio inside it,
    never trips this. What it catches is a new pairing file that overlaps an old
    one -- a whole-class snapshot paired again, or a late batch that includes
    someone who submitted on time and resubmitted after the deadline.

    Returns [(pair, [reasons])].
    """
    mine = {(p[2], p[1]) for p in planned}
    writes, receives = {}, {}                      # student -> who, from earlier pairings
    for (owner, assessor) in existing:
        if (owner, assessor) in mine:
            continue
        writes.setdefault(assessor, []).append(owner)
        receives.setdefault(owner, []).append(assessor)
    names = lambda ids: ", ".join(sorted(str(label.get(i, i)) for i in ids))
    out = []
    for p in todo:
        _, reviewer_id, author_id = p
        why = []
        if reviewer_id in writes:
            why.append(f"{label[reviewer_id]} already reviews {names(writes[reviewer_id])}")
        if author_id in receives:
            why.append(f"{label[author_id]} is already reviewed by {names(receives[author_id])}")
        if why:
            out.append((p, why))
    return out


def do_apply(base, token, planned, existing, label, path_for, args):
    todo = [p for p in planned if (p[2], p[1]) not in existing]
    already = len(planned) - len(todo)
    if already:
        print(f"  {already} of those are already assigned — they'll be left alone.")
    if not todo:
        print("\nNothing to do; every pairing in this file is already assigned.")
        return 0

    doubles = doubled_up(todo, planned, existing, label)
    if doubles:
        verb = "will be assigned anyway (--allow-second)" if args.allow_second else "will be SKIPPED"
        print(f"\n  ! {len(doubles)} would give someone a second peer review, and {verb}:")
        for (r, reviewer_id, author_id), why in doubles:
            print(f"      {label[reviewer_id]} → {label[author_id]}")
            for w in why:
                print(f"          {w}")
        if not args.allow_second:
            print("    Usually this means the pairing file overlaps an earlier one. Pair only the")
            print("    students who have no review yet (--status lists them), or pass")
            print("    --allow-second if the extra review is deliberate.")
            skip = {id(p) for p, _ in doubles}
            todo = [p for p in todo if id(p) not in skip]
            if not todo:
                print("\nNothing left to assign.")
                return 0

    print(f"\n{len(todo)} to assign.")
    if not args.apply:
        print("Dry run — nothing was changed. Re-run with --apply to assign them.")
        return 0

    print("Assigning…")
    ok, notfound = 0, 0
    for r, reviewer_id, author_id in todo:
        try:
            api(base, token, path_for(author_id), method="POST", data={"user_id": reviewer_id})
            ok += 1
        except urllib.error.HTTPError as e:
            if e.code == 404:
                notfound += 1
            print(f"  ! {label[reviewer_id]} → {label[author_id]}: {e.code} {e.reason}{post_error(e)}")
    print(f"\nAssigned {ok} of {len(todo)}.")
    if notfound:
        print(f"\n{notfound} came back 404. Canvas attaches a peer review to a submission on")
        print("this assignment, so a 404 for every student usually means one of:")
        print("  - the students submitted to a DIFFERENT assignment than --assignment points at")
        print("  - the assignment isn't published")
        print("  - peer reviews aren't enabled on it")
        print("Run --check against the same course and assignment; it tests all three.")
    return 0


def do_undo(base, token, planned, existing, label, path_for, args):
    """Remove exactly the peer reviews this pairing file assigned.

    Only pairs present in the file are touched, so a review assigned by hand
    outside it survives. A review a student has already completed is left alone
    unless --force: removing it would throw away feedback they actually wrote.
    """
    todo, done, gone = [], [], 0
    for p in planned:
        pr = existing.get((p[2], p[1]))
        if not pr:
            gone += 1
        elif pr.get("workflow_state") == "completed":
            done.append(p)
        else:
            todo.append(p)

    if gone:
        print(f"  {gone} of those aren't assigned — nothing to remove.")
    if done:
        word = "will also be removed" if args.force else "will be KEPT"
        print(f"  {len(done)} have already been completed by the reviewer and {word}.")
        for r, reviewer_id, author_id in done:
            print(f"      {label[reviewer_id]} → {label[author_id]}")
        if not args.force:
            print("    (--force removes these too, throwing away the feedback they wrote)")
    if args.force:
        todo += done

    if not todo:
        print("\nNothing to remove.")
        return 0

    print(f"\n{len(todo)} to remove:")
    for r, reviewer_id, author_id in todo:
        print(f"  {r.get('schedule',''):<22} {label[reviewer_id]} → {label[author_id]}")
    if not args.apply:
        print("\nDry run — nothing was changed. Re-run with --undo --apply to remove them.")
        return 0

    print("\nRemoving…")
    ok = 0
    for r, reviewer_id, author_id in todo:
        try:
            api(base, token, path_for(author_id), method="DELETE", data={"user_id": reviewer_id})
            ok += 1
        except urllib.error.HTTPError as e:
            print(f"  ! {label[reviewer_id]} → {label[author_id]}: {e.code} {e.reason}{post_error(e)}")
    print(f"\nRemoved {ok} of {len(todo)}.")
    return 0


if __name__ == "__main__":
    main()
