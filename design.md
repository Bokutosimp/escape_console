# Escape Console — Design Doc

CTF challenge. Fake terminal in browser. Text-adventure that hides a flag behind a
secret choice discoverable by reading the client-side JS.

---

## 1. What exists now

**Stack**
- `server.js` — Express. Serves `public/`, one `POST /` game endpoint. Flag from `process.env.GZCTF_FLAG`.
- `public/index.html` — console DOM (`#output`, `#inputLine`, `#prompt`, `#consoleInput`).
- `public/script.js` — client game loop + state machine.
- `public/style.css` — black bg, green (`#00ff88`) text, JetBrains Mono.

**Game states**
`waiting → first_choice → flag → waiting`

**Intended solve path**
1. Player types `start`.
2. Sees 3 fake choices: Go north / Go south / Stay still — all = game over.
3. Real path is hidden: `script.js` line 38 has comment `// secret choice fly up`.
4. Player reads source (F12 / view-source), finds `fly up`.
5. `fly up` → state `flag` → prompt "Say the magic word...".
6. Player types `flag` → server returns real flag.

**Challenge type:** client-side source inspection. Easy tier.

---

## 2. Problems with current version

### Gameplay / CTF logic
- **P1 — Solve is trivial + guessable.** "Say the magic word" → answer literally is `flag`. No real puzzle. First guess for most CTF players.
- **P2 — Secret is a plain comment.** `// secret choice fly up` hands the answer away. No decoding, no effort.
- **P3 — Flag served with zero gate.** Any POST `{command:"flag", state:"flag"}` returns flag. Can skip whole game with one `curl`. State is client-supplied and trusted.
- **P4 — Dead-end game overs.** north/south/stay all just die. No lore, no hint, no reward for exploring.
- **P5 — No win feedback.** Flag prints as plain text line. No moment.

### Design / theme (the "console green hacker" ask)
- **D1 — Output wipes every line.** `printLine` does `output.innerHTML = ''` — only ever shows ONE line. Kills the terminal-history feel entirely. Biggest visual problem.
- **D2 — No prompt in history.** Typed commands vanish. Real terminals echo `> your command` above output.
- **D3 — Static, no life.** No cursor blink, no boot sequence, no typing effect, no scanlines. Looks like a plain textarea, not a hacker console.
- **D4 — Single flat green.** One color for everything. No dim/bright/error(red)/success(bright-green) tiers.
- **D5 — No visual identity.** No ASCII banner, no fake hostname prompt (`user@escape:~$`), no CRT vibe.

### Code hygiene
- **C1 — `script.js` bug.** `postRequest` mixes `await` + `.then`, assigns to implicit global `res`/`data`. Fragile. Works by luck.
- **C2 — No input history** (up-arrow to repeat last command).
- **C3 — README empty.**

---

## 3. Proposed improvements

Ordered by impact. Do theme first (T) — that's the ask. Then optionally harden puzzle (G).

### T1 — Append, don't wipe (fixes D1, D2) ★ highest impact
Rewrite `printLine` to APPEND lines and keep scroll history. Echo the player's
command as a dim `> command` line before the response. This alone turns it from
"one-line box" into "terminal".

```js
function printLine(text, cls = '') {
  const line = document.createElement('div');
  line.className = 'line ' + cls;
  line.textContent = text;
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}
// on submit: printLine('> ' + command, 'cmd');
```

### T2 — Boot sequence (fixes D3, D5)
On load, type out a fake boot log line-by-line before "Type 'start'":
```
[  OK  ] Mounting /dev/flag ...
[  OK  ] Starting escape daemon ...
[ WARN ] Unauthorized access detected ...
ESCAPE CONSOLE v2.0 — connection established
```
Sells the hacker fantasy immediately.

### T3 — Color tiers (fixes D4)
CSS classes on `.line`:
- `.cmd` — dim green `#00994f` (echoed input)
- `.err` — red `#ff5555` (invalid / game over)
- `.ok`  — bright green `#00ff88` (default)
- `.flag`— glowing bright `#5affaf` + `text-shadow` (the win)

### T4 — CRT / hacker polish (fixes D3, D5)
- Blinking block cursor after prompt.
- Fake prompt string: `guest@escape:~$` instead of bare `>`.
- Optional scanline overlay + subtle green `text-shadow` glow.
- Optional per-char typing effect on server responses.
- ASCII-art banner on `start`.

### T5 — Input history (fixes C2)
Up/Down arrow cycles previous commands. Standard terminal expectation.

### G1 — Real puzzle instead of "magic word" (fixes P1, P2)
Replace `// secret choice fly up` + literal `flag` answer with something that
takes actual work. Options (pick one):
- Hide `fly up` as base64/rot13/hex in a comment or fake asset → decode.
- Magic word = a value derived from source (a hash, a reversed string, a var).
- Multi-step: `fly up` reveals a riddle whose answer is the magic word.

### G2 — Server-side gate (fixes P3)
Don't trust client `state`. Track progress server-side (session/signed token),
or at minimum require the magic word to equal a non-obvious server secret so a
blind `curl` can't dump the flag. Keeps the intended path meaningful.

### G3 — Lore on dead-ends (fixes P4)
Give north/south/stay flavor text + a subtle hint ("the sky is the only way out")
so exploring rewards the player and nudges toward `fly up`.

### C-fixes
- Rewrite `postRequest` cleanly (single async/await, no implicit globals) — C1.
- Fill README: what it is, run steps (`npm i`, set `GZCTF_FLAG`, `node server.js`) — C3.

---

## 4. Suggested scope for this pass

**Must (theme — the ask):** T1, T2, T3, T4, plus C1 fix (needed for T1).
**Nice:** T5, G3.
**Later (harder, changes challenge balance):** G1, G2.

Result: same challenge, but reads like a real green hacker console with scrolling
history, boot sequence, colored output, blinking cursor, and a win that feels earned.

---

## 5. Encrypted secret + built-in decrypt tool (implements G1)

**Goal:** kill the "just type the obvious word" solve (P1/P2). The `fly up` command
is no longer sitting in a plain comment. Instead it's hidden as ciphertext, and the
terminal ships its own `decrypt` tool. Player has to (a) find the ciphertext,
(b) realize the tool exists, (c) run it. Two discoveries + one decode = a real
(but still beginner-friendly) puzzle. Fits the hacker lore: intercept a signal,
crack it, use it.

### 5.1 Lore framing

The console is a hijacked node. There's an **intercepted transmission** buried in
the system — garbled, encrypted. The station gives you a `decrypt` utility. Crack
the transmission to learn the escape vector.

### 5.2 New terminal commands (client-side, always available)

These work at any time, independent of game state — they're "system tools", not
game moves. That separation is itself a hint that the terminal is more than a toy.

| Command            | Output                                                             |
|--------------------|-------------------------------------------------------------------|
| `help`             | Lists tools: `help`, `scan`, `decrypt <text>`, `clear`, `start`.  |
| `scan`             | Lore + reveals the ciphertext (the "intercepted transmission").   |
| `decrypt <text>`   | Runs the cipher on `<text>`, prints plaintext.                    |
| `clear`            | Wipes the screen (keeps state).                                   |

`start` stays the game entry. Dead-end forest choices unchanged (G3 lore optional).

### 5.3 Cipher choice

"Simple" is the requirement. Options considered:

| Cipher   | Example (`fly up`)   | Verdict                                                      |
|----------|----------------------|-------------------------------------------------------------|
| Base64   | `Zmx5IHVw`           | Encoding, not encryption. Looks "hacker" but any online box cracks it in 1s. Too well-known. |
| ROT13    | `syl hc`             | Trivial, self-inverse, no key. Good but *too* easy — some solvers read it raw. |
| **Caesar +key** | `iob xs` (shift 3) | **Recommended.** Simple, but needs the key → forces use of the built-in tool instead of an online decoder. |
| XOR +key | `1f 07 ...` (hex)    | Feels great but fiddly for a beginner box. Save for a harder version. |

**Recommendation: Caesar cipher with a small numeric key** the player must find.
- Ciphertext lives in `scan` output.
- The **key** is hidden separately (see 5.4) so the puzzle isn't a one-liner.
- `decrypt` takes the key: `decrypt <text> <shift>` (or `decrypt --key N <text>`).
- Wrong key → garbage out (with a lore nudge: `signal still scrambled`).

If you'd rather keep it dead simple, drop the key and use ROT13 with a keyless
`decrypt <text>`. Tell me which and I'll build that instead.

### 5.4 Where the pieces hide

- **Ciphertext** → printed by `scan`. Also survives `view-source` (defense in depth):
  players who inspect JS find the same blob, not the answer.
- **Key** → embedded in lore so it reads as flavor, not a giveaway. Candidates:
  - a number in the boot log (`[ OK ] cipher rotor @ offset 3`), or
  - inside `scan` text (`rotor drift: 3 clicks`), or
  - as an HTML comment in `index.html` for the source-divers.
  Recommend: put it in the boot log **and** an HTML comment — two paths to it.

### 5.5 Intended solve flow

```
start            -> forest, dead ends (north/south/stay = game over + hint)
help             -> discovers: scan, decrypt tools exist
scan             -> "Intercepted transmission: iob xs"  (+ lore)
                    (key found in boot log / source: shift 3)
decrypt iob xs 3 -> "fly up"
fly up           -> ascend -> "Say the magic word..."
flag             -> server returns real flag   (unchanged, still server-side)
```

### 5.6 Example transcript

```
guest@escape:~$ help
available tools:
  scan             sweep local memory for stray signals
  decrypt <t> <n>  rotor-decode an intercepted string (n = rotor offset)
  clear            clear the screen
  start            begin the escape sequence

guest@escape:~$ scan
[!] stray signal found in /dev/mem
    intercepted transmission: iob xs
    source rotor was spinning... check the boot log for its offset.

guest@escape:~$ decrypt iob xs 3
[decrypt] rotor offset 3 ...
[decrypt] plaintext: fly up

guest@escape:~$ start
...
```

### 5.7 What changes in code

- **`script.js`**: add command router for `help` / `scan` / `decrypt` / `clear`
  before the game-state branch. Add `caesar(text, shift)` helper. Remove the
  `// secret choice fly up` giveaway comment.
- **`index.html`**: optional HTML comment holding the rotor offset (source path).
- **`server.js`**: unchanged. `fly up` still triggers the ascend state; flag still
  gated server-side. The puzzle is purely how the player *learns* `fly up`.
- **Security note:** cipher is client-side so it's crackable by a determined
  source-diver — that's fine and intended for this tier. The **flag** stays behind
  the server, so the puzzle can't be skipped to grab the flag directly (still worth
  doing G2 to fully close the `curl` shortcut).

### 5.8 Open questions for you

1. Caesar **with key** (recommended, forces the tool) or keyless **ROT13** (simplest)?
2. Command names: `scan` / `decrypt` ok, or want different lore words
   (`intercept`, `crack`, `rotor`, `sig`)?
3. Keep the dead-end forest game, or lean fully into the hacker lore and reskin the
   forest as a "locked system" theme?

---

## 6. Finalized plan (approved — supersedes §5 recommendations)

### 6.1 Approved decisions
- Cipher: **Caesar + key** (not base64/ROT13 — key forces use of the built-in tool).
- Tool names: **`intercept`**, **`rotor`**, **`crack`**.
- **Keep the forest game.** Dead-ends now drop breadcrumbs instead of pure punishment.
- **Web-only / self-contained:** solvable using only the terminal's own commands. No
  cyberchef, python, or online decoder needed. curl is allowed (it still talks to the
  live server) — but a *downloaded copy* of the files must NOT be solvable offline.

### 6.2 The one architectural change that makes it "web-only"

Today the game logic + secret live in `script.js` (client). Anyone can save the file
and read `fly up`. To meet "cannot be solved from downloaded files":

**Move all secret logic server-side. The client becomes a dumb terminal.**

- `script.js` no longer knows the ciphertext, the key, the cipher, or the win path.
- Every command the client doesn't handle locally (only `clear` is local) is POSTed to
  the server. Server returns the text to print + the next state.
- A saved copy of `index.html` + `script.js` = an empty shell. It renders a prompt and
  forwards keystrokes to a server that isn't there → nothing to solve.
- To solve you MUST talk to the running instance (browser or curl). That's the goal.

> Note this does not stop someone reading a public writeup and cur/l-ing `fly up`
> directly — no client/server design can, and you said curl is fine. It stops the
> "download the static files and grep the answer" shortcut, which is the real leak today.

### 6.3 The three tools (all server-side, work in any state)

| Command              | Server response (lore + payload)                                            |
|----------------------|----------------------------------------------------------------------------|
| `intercept`          | Sniffs the wire. Returns the **ciphertext** + a nudge toward `rotor`.       |
| `rotor`              | Shows the cipher **rotor offset**, encoded as a Roman numeral. Nudge to `crack`. |
| `crack <text> <n>`   | Caesar-decodes `<text>` by offset `<n>`. Right `n` → readable; wrong `n` → garbage. |
| `clear`              | (client-local) wipes screen, keeps state.                                   |

Values (example, shift = 3):
- plaintext secret = `fly up`
- `CIPHERTEXT = caesar("fly up", +3)` = `iob xs`
- `rotor` prints offset `3` as `III`
- `crack iob xs 3` → `fly up`

### 6.4 Progressive disclosure (why it's hard the first time, fast after)

Difficulty comes from *discovery + chaining*, not cipher math. Each step reveals the
next — guided, not guess-hell:

1. `help` lists only `help`, `start`, `clear`. The three tools are **hidden**.
2. `start` → forest. Dead-ends (`go north/south/stay`) now print a breadcrumb, e.g.
   *"as you die, the wire crackles — a signal you could almost `intercept`."*
   → player learns `intercept` exists.
3. `intercept` → ciphertext + *"rotor-encrypted. inspect the `rotor`."*
   → learns `rotor`.
4. `rotor` → *"rotor locked at position III. feed a signal to `crack`."*
   → learns `crack`, gets key (must read Roman III = 3).
5. `crack iob xs 3` → `fly up` + *"a phrase of ascension. speak it where you stand."*
6. Back in the forest, type `fly up` → ascend → *"say the magic word..."*
7. `flag` → server returns the real flag (unchanged, still env-gated).

First-timer must: notice tools are hidden, read breadcrumbs, convert a Roman numeral,
chain 3 tools in order, realize the plaintext is a *forest command*, then recall the
magic word. Estimated ~15 min cold. Experienced solver: 2–3 min.

### 6.5 Server design (`server.js`)

Single POST handler becomes a small command router. Sketch:

```
POST /  { command, state }  ->  { message, state }

const SHIFT = 3;
const caesar = (s, n) => s.replace(/[a-z]/g, c =>
  String.fromCharCode((c.charCodeAt(0) - 97 + n + 26) % 26 + 97));
const CIPHERTEXT = caesar("fly up", SHIFT);      // "iob xs"

route(command):
  "help"                 -> tool list (hides intercept/rotor/crack)
  "intercept"            -> `intercepted transmission: ${CIPHERTEXT} ...`
  "rotor"                -> `rotor locked at position: III ...`
  /^crack (.+) (\d+)$/   -> caesar(text, -n)  (readable only when n === SHIFT)
  "start"                -> forest intro, state=first_choice
  forest moves           -> as today, but game-over text carries the breadcrumb
  "fly up" (first_choice)-> ascend, state=flag
  "flag"  (flag state)   -> process.env.GZCTF_FLAG
  else                   -> "unknown command"
```

Game logic moves fully server-side so the client holds no secret. State still passed by
the client for now (acceptable this tier; full session hardening = separate G2 task).

### 6.6 Client changes (`script.js`)

- Delete client game logic + the `// secret choice fly up` comment.
- Keep: terminal I/O, boot sequence, history, cursor, `clear` (local).
- Every entered command except `clear` → `postRequest('/', {command, state})` → print
  `message`, set `state`. That's the whole client now.
- Colour hints unchanged (err/warn/flag classes driven by response text or a `cls`
  field the server can optionally send).

### 6.7 index.html
- No rotor offset in an HTML comment anymore (that would leak to downloaders). Key comes
  only from the live `rotor` response. Keeps the web-only property intact.

### 6.8 Edge cases / polish
- `crack` with wrong arg count → lore usage hint: `usage: crack <signal> <offset>`.
- `crack` wrong key → returns garbage (don't say "wrong" — let the player judge; that's
  the puzzle). Optional subtle nudge if output isn't alphabetic-ish.
- Tools usable before `start` (they're system tools) — reinforces "terminal > toy".
- `fly up` only valid in forest (`first_choice`) state, as today.

### 6.9 What this closes from earlier sections
- P1/P2 (trivial secret) → solved: secret is encrypted + gated behind a tool chain.
- The static-file leak → solved: nothing secret ships to the client.
- Still open: G2 full state hardening — addressed in §7 below.

---

## 7. G2 — server-authoritative session state (close the curl skip)

### 7.1 The hole today
Client sends `state` in every POST and the server trusts it. So one request forges the
end:
```
curl ... -d '{"command":"flag","state":"flag"}'   ->  FLAG{...}
```
No `start`, no `fly up`, no tools. That's the teleport we want dead.

### 7.2 Fix: server owns the state, client never sends it

Server keeps per-player progress and ignores any `state` in the request body.

- On first hit, server issues a session id in an **httpOnly cookie** and creates a
  progress record.
- Progress lives server-side: `{ state, cracked }`.
- Every command reads/writes that record. The client no longer sends or sees `state`.

```
// server.js
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
app.use(cookieParser());

const sessions = new Map();   // sid -> { state, cracked }

function progress(req, res) {
  let sid = req.cookies.sid;
  if (!sid || !sessions.has(sid)) {
    sid = crypto.randomUUID();
    sessions.set(sid, { state: 'waiting', cracked: false });
    res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax' });
  }
  return sessions.get(sid);
}
```

Request shape shrinks to `{ command }` — no `state` field at all.

### 7.3 Rules with server state

| Command            | Guard                                  | Effect                          |
|--------------------|----------------------------------------|---------------------------------|
| `start`            | always                                 | `state = first_choice` (resets `cracked`) |
| `intercept`/`rotor`| always                                 | none (info only)                |
| `crack <t> <n>`    | always                                 | if `n` correct → `cracked = true` |
| `fly up`           | `state === first_choice` **(+ mode B: `cracked`)** | `state = flag`     |
| `flag`             | `state === flag`                       | return `GZCTF_FLAG`             |
| forest moves       | `state === first_choice`               | game-over (+breadcrumb), `state=waiting` |

`flag` can no longer be reached without the server itself having set `state = flag`,
which only `fly up` does, which only `start` unlocks. Teleport is dead. curl must now
walk the real order:
```
start  ->  (learn fly up)  ->  fly up  ->  flag
```

### 7.4 Two enforcement modes — pick one

- **Mode A (recommended): block state-forging only.** `fly up` needs `state ===
  first_choice`. A solver who already knows `fly up` can still `start` then `fly up`
  without touching the tools. Fair: you're not forcing a specific path, just forbidding
  teleports. Standard CTF posture.

- **Mode B (strict): force the tool chain.** `fly up` also requires `cracked === true`,
  i.e. the player must have run `crack` with the correct offset in this session first.
  Even a solver who knows the answer must walk `intercept → rotor → crack`. Fully
  enforces "solve it with the built-in tools." Slight cost: blocks anyone who deduces
  `fly up` another way, which can feel artificial. Choose this only if forcing the
  intended path matters more than solver freedom.

Recommend **Mode A** for a normal CTF; **Mode B** if this is a teaching box where the
tool chain IS the lesson.

### 7.5 Cost / tradeoffs
- Adds one dep: `cookie-parser` (or hand-parse the Cookie header, ~5 lines, no dep).
- In-memory `Map` = simplest; progress resets if the server restarts and grows over time.
  For a short-lived CTF instance that's fine. If you need persistence/scale, swap for a
  signed stateless token (HMAC the progress, client echoes it back, server verifies the
  signature) — no store, survives restart, but more code. In-memory recommended for this
  tier.
- Client change: stop sending `state`; just POST `{ command }` and print `message`.
  Rely on the cookie (fetch sends it automatically same-origin).

### 7.6 Net result
- Static files: no secret (from §6).
- Flag: env-gated (existing) **and** now state-gated server-side (§7).
- Minimum to get the flag = a live session that actually walked `start → fly up → flag`
  (Mode A) or `start → intercept → rotor → crack → fly up → flag` (Mode B).
- Only inherent residue: someone who already knows `fly up`+`flag` can script the
  minimal walk. Unavoidable for any challenge; not worth more engineering.

---

## 8. Build plan — lightweight, Mode A

### 8.1 Weight budget (keep it small)
- **No new heavy deps.** Keep `express`, `cors`, `dotenv`. Instead of `cookie-parser`,
  hand-parse the `Cookie` header (~5 lines) — one fewer dependency.
- Vanilla JS client, no framework, no bundler. Everything inline in the 3 existing files.
- Server stays a single `server.js`. Session store = one in-memory `Map`.
- No build step, no new assets. Fonts already loaded. Target: whole app still a handful
  of KB.

### 8.2 Task slices (do in order; each is independently testable)

**T1 — Server session scaffold (no behaviour change yet)**
- Add `sessions = new Map()` and a `progress(req,res)` helper that reads/creates a `sid`
  cookie by hand-parsing `req.headers.cookie`, sets `Set-Cookie` on new.
- Record shape `{ state:'waiting' }`.
- Done when: two curls without a cookie get two different `sid`s; a curl reusing the
  cookie keeps its `sid`.

**T2 — Move game logic server-side, drop client `state`**
- Server POST reads `{ command }` only; uses session `state`, never body `state`.
- Port current game states (`waiting → first_choice → flag`) into the server router.
- `start`, forest moves, `fly up`, `flag` all handled server-side.
- Done when: full original game (start → fly up → flag) works end-to-end via curl with a
  cookie jar, and `{"command":"flag"}` on a fresh session is rejected (teleport dead).

**T3 — Caesar tools: `intercept`, `rotor`, `crack`**
- Add `caesar(s,n)` helper, `SHIFT=3`, `CIPHERTEXT=caesar("fly up",3)` = `iob xs`.
- Route `intercept` (returns ciphertext), `rotor` (returns `III`), `crack <t> <n>`
  (returns `caesar(t,-n)`), all with lore text.
- Tools work in any state; they don't mutate game state (Mode A).
- Done when: `crack iob xs 3` → `fly up`; wrong offset → garbage; usage hint on bad args.

**T4 — Breadcrumb lore in forest + hidden tools in `help`**
- Forest game-over lines carry the `intercept` nudge.
- `intercept` nudges `rotor`; `rotor` nudges `crack`; `crack` output nudges "speak it".
- `help` lists only `help`, `start`, `clear` (tools stay hidden).
- Done when: a cold reader can follow the chain start→…→flag using only on-screen hints.

**T5 — Trim client to dumb terminal**
- `script.js`: remove all game logic + the `// secret choice fly up` comment.
- Keep boot, history, cursor, colour classes, `clear` (local only).
- Every non-`clear` command → `postRequest('/', { command })`; print `message`,
  apply optional `cls` from response for colour.
- fetch must send the cookie: same-origin default already does; keep it.
- Done when: browser playthrough matches curl; saved copy of the files solves nothing.

**T6 — Remove leaks from static files**
- Confirm no ciphertext, key, or `fly up` string anywhere in `index.html` / `script.js`.
- Done when: `grep -ri "fly up\|iob\|shift\|rotor" public/` returns nothing meaningful.

**T7 — Verify + polish**
- curl full solve (with cookie jar) and the teleport-rejected case.
- Playwright browser run: boot, help, intercept, rotor, crack, fly up, flag — screenshot
  the flag reveal; assert zero console errors.
- Fill `README.md` (run steps, env var).
- Done when: both paths pass and screenshots look right.

### 8.3 Server response contract (fix once, use everywhere)
```
POST /  { command }  ->  { message: string, cls?: 'err'|'warn'|'flag'|'' }
```
- Drop `state` from the response too (client no longer needs it — server owns it).
- Optional `cls` lets the server colour a line (e.g. flag reveal = `flag`, game-over =
  `err`) instead of the client regex-sniffing the text. Cleaner.

### 8.4 Quick regression checklist (run after each slice)
- [ ] `start` then `fly up` then `flag` returns the flag (browser + curl).
- [ ] Fresh session `flag` / forged `state` → no flag.
- [ ] `crack iob xs 3` → `fly up`; `crack iob xs 4` → garbage.
- [ ] Tools work before `start`.
- [ ] No secret strings in `public/`.
- [ ] No console errors; input flows with lines; full-viewport CRT theme intact.
