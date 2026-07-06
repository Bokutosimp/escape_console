const input = document.getElementById('consoleInput');
const output = document.getElementById('output');
const consoleEl = document.getElementById('console');
const typed = document.getElementById('typed');

let locked = true;              // block input during boot / awaiting server
const history = [];             // previous commands (up/down arrow)
let historyIdx = 0;

// --- output --------------------------------------------------------------
// Appends a line and keeps scroll pinned to bottom. cls: '' | 'cmd' | 'err'
// | 'warn' | 'flag'. Never wipes existing history.
function printLine(text, cls = '') {
  const line = document.createElement('div');
  line.className = 'line' + (cls ? ' ' + cls : '');
  line.textContent = text;
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
  return line;
}

// Types a line out char-by-char for the boot/atmosphere lines.
function typeLine(text, cls = '', speed = 18) {
  return new Promise(resolve => {
    const line = printLine('', cls);
    if (!text.length) return resolve();
    let i = 0;
    const timer = setInterval(() => {
      line.textContent += text[i++];
      output.scrollTop = output.scrollHeight;
      if (i >= text.length) { clearInterval(timer); resolve(); }
    }, speed);
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- server --------------------------------------------------------------
// The client is a dumb terminal: it forwards the command and prints whatever
// the server returns. All game logic + secrets live server-side.
async function postRequest(url, data) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json' },
    });
    const json = await res.json();
    if (json && typeof json.message === 'string') return json;
    printLine('No message received from server.', 'err');
    return null;
  } catch (err) {
    console.error('Error:', err);
    printLine('Connection lost. The link to the host went dark.', 'err');
    return null;
  }
}

// --- boot sequence -------------------------------------------------------
async function boot() {
  const lines = [
    ['[  OK  ] Mounting /dev/flag ...', ''],
    ['[  OK  ] Starting escape daemon ...', ''],
    ['[ WARN ] Unauthorized session detected ...', 'warn'],
    ['[  OK  ] Trace route scrambled ...', ''],
    ['ESCAPE CONSOLE v2.0 — connection established', ''],
    ["Type 'help' to list commands, or 'start' to begin.", ''],
  ];
  for (const [text, cls] of lines) {
    await typeLine(text, cls, 8);
    await sleep(50);
  }
  locked = false;
}

// --- command handling ----------------------------------------------------
async function handleCommand(command) {
  const lower = command.toLowerCase();

  if (lower === 'clear') {
    output.innerHTML = '';
    return;
  }

  locked = true;
  const data = await postRequest('/', { command });
  if (data) {
    printLine(data.message, data.cls || '');
  }
  locked = false;
}

// --- input handling ------------------------------------------------------
function syncTyped() { typed.textContent = input.value; }

input.addEventListener('input', syncTyped);

input.addEventListener('keydown', function (event) {
  if (event.key === 'Enter') {
    if (locked) return;
    const command = input.value.trim();
    input.value = '';
    syncTyped();
    if (command) {
      history.push(command);
      historyIdx = history.length;
      printLine('guest@escape:~$ ' + command, 'cmd');
      handleCommand(command);
    }
  } else if (event.key === 'ArrowUp') {
    if (historyIdx > 0) {
      historyIdx--;
      input.value = history[historyIdx];
      syncTyped();
    }
    event.preventDefault();
  } else if (event.key === 'ArrowDown') {
    if (historyIdx < history.length - 1) {
      historyIdx++;
      input.value = history[historyIdx];
    } else {
      historyIdx = history.length;
      input.value = '';
    }
    syncTyped();
    event.preventDefault();
  }
});

// keep the console focused; clicking anywhere refocuses the hidden input
document.addEventListener('click', () => input.focus());
window.addEventListener('load', () => input.focus());

boot();
