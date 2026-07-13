const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const app = express();
require('dotenv').config();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- session state (server-authoritative, Mode A) ------------------------
// Client never sends game state; the server owns it, keyed by an httpOnly sid
// cookie. Hand-parse the Cookie header to avoid a cookie-parser dependency.
const sessions = new Map(); // sid -> { state }

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach(pair => {
    const i = pair.indexOf('=');
    if (i > -1) out[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  });
  return out;
}

function progress(req, res) {
  const sid = parseCookies(req.headers.cookie).sid;
  if (sid && sessions.has(sid)) return sessions.get(sid);
  const newSid = crypto.randomUUID();
  const rec = { state: 'waiting' };
  sessions.set(newSid, rec);
  res.cookie('sid', newSid, { httpOnly: true, sameSite: 'lax' });
  return rec;
}

// --- cipher --------------------------------------------------------------
const SHIFT = 3;
const caesar = (s, n) =>
  s.replace(/[a-z]/gi, c => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + n + 26) % 26) + base);
  });
const CIPHERTEXT = caesar('fly up', SHIFT); // "iob xs"
const ROMAN = 'III';                        // SHIFT rendered for the rotor readout

// --- helper: build a response line --------------------------------------
const reply = (res, message, cls = '') => res.json({ message, cls });

// --- routes --------------------------------------------------------------
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

app.post('/', (req, res) => {
  const raw = (req.body && req.body.command ? String(req.body.command) : '').trim();
  const lower = raw.toLowerCase();
  const p = progress(req, res);

  // --- system tools: available in any state, never mutate game state -----
  if (lower === 'help') {
    return reply(res,
      'available commands:\n' +
      '  start   begin the escape sequence\n' +
      '  clear   clear the screen\n' +
      '  help    show this list');
  }

  if (lower === 'ps') {
    return reply(res,
      '  PID TTY          TIME CMD\n' +
      '    1 ?        00:00:01 escape-daemon\n' +
      '   14 ?        00:00:00 rotor-svc\n' +
      '   27 ?        00:00:07 intercept --listen wire0   (unauthorized)\n' +
      '[ps] a stray tap is running. run its name to read what it captured.');
  }

  if (lower === 'intercept') {
    return reply(res,
      '[intercept] tapping the wire...\n' +
      `[intercept] captured signal: ${CIPHERTEXT}\n` +
      '[intercept] this signal is rotor-encrypted. inspect the rotor.');
  }

  if (lower === 'rotor') {
    return reply(res,
      '[rotor] cipher rotor online.\n' +
      `[rotor] locked at position: ${ROMAN}\n` +
      '[rotor] feed a signal to crack: crack <signal> <offset>');
  }

  if (lower.startsWith('crack')) {
    const m = raw.match(/^crack\s+(.+)\s+(\d+)\s*$/i);
    if (!m) return reply(res, 'usage: crack <signal> <offset>', 'warn');
    const text = m[1];
    const key = parseInt(m[2], 10);
    const out = caesar(text, -key);
    return reply(res,
      `[crack] rotor offset ${key}...\n` +
      `[crack] plaintext: ${out}\n` +
      "[crack] if that reads like a move, go back to the forest ('start') and do it.");
  }

  // --- game engine -------------------------------------------------------
  if (lower === 'start') {
    p.state = 'first_choice';
    return reply(res,
      'Game started!\n' +
      'You are in a dark forest. What do you do?\n' +
      '- Go north\n- Go south\n- Stay still');
  }

  if (p.state === 'first_choice') {
    if (lower === 'fly up') {
      p.state = 'flag';
      return reply(res, 'You suddenly lift off the ground... ascending...\nSay the magic word...');
    }
    const deaths = {
      'go north': 'You go north and a barbarian cuts you down.',
      'go south': 'You go south and fall into a pit.',
      'stay still': 'You wait and a bear finds you.',
    };
    if (deaths[lower]) {
      p.state = 'waiting';
      return reply(res,
        `${deaths[lower]} Game over!\n` +
        'As the world fades, a fan spins somewhere — this node is still running something.\n' +
        "See what's alive with 'ps', then 'start' to play again.",
        'err');
    }
    return reply(res, "Invalid choice. Try: 'Go north', 'Go south', or 'Stay still'.", 'err');
  }

  if (p.state === 'flag') {
    if (lower === 'flag') {
      p.state = 'waiting';
      return reply(res, `${process.env.GZCTF_FLAG}\nType 'start' to play again.`, 'flag');
    }
    p.state = 'waiting';
    return reply(res, "Wrong word... the sky rejects you.\nType 'start' to play again.", 'err');
  }

  // waiting state, unknown command
  return reply(res, "Unknown command. Type 'help' or 'start'.", 'err');
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
