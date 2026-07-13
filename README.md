# escape_console

A CTF terminal-escape challenge. A green-phosphor hacker console runs a small
text-adventure; the flag is hidden behind an encrypted "escape vector" the player
must crack using the terminal's own built-in tools.

## Solve path (spoiler)

1. `help` / explore — the forest game has a hidden way out.
2. Dying in the forest hints the node is still running something — list it with `ps`.
3. `ps` → a stray `intercept` process is running; run its name.
4. `intercept` → captured ciphertext (`iob xs`), rotor-encrypted.
5. `rotor` → rotor offset (`III` = 3).
6. `crack iob xs 3` → `fly up`.
7. `start`, then `fly up` → "say the magic word".
8. `flag` → the real flag.

The cipher, key, and game logic all live server-side, so the challenge can only be
solved against the running instance (browser or `curl`) — not from downloaded files.
Game state is server-authoritative (session cookie), so steps can't be skipped by
forging state.

## Run

```bash
npm install
GZCTF_FLAG='FLAG{your_flag_here}' node server.js
# open http://localhost:5000
```

`GZCTF_FLAG` sets the flag returned on solve. On Windows PowerShell:

```powershell
$env:GZCTF_FLAG='FLAG{your_flag_here}'; node server.js
```

## Stack

- `server.js` — Express game engine + Caesar tools + session state.
- `public/` — dumb terminal client (vanilla JS/CSS, CRT theme). Holds no secrets.
