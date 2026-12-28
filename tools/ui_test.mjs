// Usage: node ui_test.mjs <routes|play|all|frame> [width...]
//   routes  every page at the given widths: nothing too wide, buttons at least 44 px, labels and headings in order
//   play    goes through every step like a reader, with real clicks and keys
//   all     every step of all 15 questions to its end: without a mistake, then with nothing but mistakes
//   frame   the page inside another page that allows scripts only
// TRAINER=<address or file> tests that copy, for example the page online. Needs Node 22+ and Chrome (path in CHROME).
import { spawn } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TARGET = process.env.TRAINER || join(HERE, '..', 'index.html');
const FILE = /^https?:/.test(TARGET) ? TARGET : pathToFileURL(TARGET).href;
const [, , part, ...sizes] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- a browser of its own, driven over the DevTools protocol ----------

const profile = await mkdtemp(join(tmpdir(), 'trainer-'));
const browser = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--disable-features=IsolateSandboxedIframes', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
let port = '';
for (let i = 0; i < 100 && !port; i += 1) {
  await wait(100);
  port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0];
}
const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok, no) => {
  socket.onopen = ok;
  socket.onerror = no;
});
const waiting = new Map();
const worlds = new Map();
const errors = [];
let loaded = () => {};
let last = 0;
socket.onmessage = (message) => {
  const d = JSON.parse(message.data);
  if (d.id) {
    const [ok, no] = waiting.get(d.id);
    waiting.delete(d.id);
    if (d.error) {
      no(new Error(d.error.message));
    } else {
      ok(d.result);
    }
  } else if (d.method === 'Runtime.exceptionThrown') {
    errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  } else if (d.method === 'Runtime.executionContextCreated') {
    worlds.set(d.params.context.auxData.frameId, d.params.context.id);
  } else if (d.method === 'Page.loadEventFired') {
    loaded();
  }
};
const send = (method, params = {}) => new Promise((ok, no) => {
  last += 1;
  waiting.set(last, [ok, no]);
  socket.send(JSON.stringify({ id: last, method, params }));
});
await send('Page.enable');
await send('Runtime.enable');
let world;
const p = {
  errors,
  send,
  async size(w, h) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  },
  async goto(url) {
    const done = new Promise((r) => {
      loaded = r;
    });
    await send('Page.navigate', { url });
    await done;
  },
  async eval(code) {
    const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true, contextId: world });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r.result.value;
  },
};

// ---------- what the tests use ----------

const bad = [];
const check = (ok, what) => {
  if (!ok) {
    bad.push(what);
  }
};
const text = (sel) => p.eval(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((n) => n.textContent.trim())`);
const click = (label, nth = 0) => p.eval(`(() => {
  const b = [...document.querySelectorAll('button, a')].filter((n) => n.textContent.trim().startsWith(${JSON.stringify(label)}))[${nth}];
  if (!b) throw new Error('no button: ' + ${JSON.stringify(label)});
  b.click();
})()`);
const route = async (hash) => {
  await p.eval(`location.hash = ${JSON.stringify(hash)}`);
  await p.eval('new Promise((r) => setTimeout(r, 30))');
};
// Words of the program must never reach the reader.
const clean = async (where) => {
  const found = await p.eval(`(document.querySelector('main').innerText.match(/\\b(?:false|true|null|undefined|NaN)\\b|\\[object|\\$\\{/g) || []).join(' ')`);
  check(!found, `${where}: „${found}“ on the page`);
};

// Like a reader: the mouse goes to the middle of the thing and presses there.
const press = async (find) => {
  const [x, y] = await p.eval(`(() => {
    const n = ${find};
    n.scrollIntoView({ block: 'center' });
    const b = n.getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  })()`);
  for (const kind of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type: kind, x, y, button: 'left', clickCount: 1 });
  }
};
const FIELD = `document.querySelector('.add input')`;
const ADD = `document.querySelector('.add button')`;
const write = async (value) => {
  await press(FIELD);
  await send('Input.insertText', { text: value });
};
const type = async (value) => {
  await write(value);
  await press(ADD);
};
const saved = () => p.eval(`JSON.parse(localStorage.getItem('jgufi-finaluri-15'))`);
const again = async (hash) => {
  await p.goto('about:blank');
  await p.goto(FILE + hash);
};
const active = () => p.eval(`document.activeElement.tagName + ':' + document.activeElement.textContent.trim().slice(0, 30)`);

if (part === 'routes') {
  for (const w of sizes.map(Number)) {
    await p.size(w, 900);
    await p.goto(FILE);
    const routes = ['#/', '#/bileti', '#/magalitebi'];
    for (let n = 1; n <= 15; n += 1) {
      routes.push(`#/${n}/read`, `#/${n}/list`, `#/${n}/say`, `#/${n}/example`);
    }
    for (const r of routes) {
      await route(r);
      const wide = await p.eval(`[...document.querySelectorAll('main, main *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 0.5 || n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline' && n.clientWidth > 0).map((n) => n.tagName + '.' + n.className).slice(0, 3)`);
      check(wide.length === 0, `${w} ${r}: too wide ${wide}`);
      const small = await p.eval(`[...document.querySelectorAll('button, .button, .step, .back a, .questions a, summary, input[type=text], textarea, .marks label')].filter((n) => { const b = n.getBoundingClientRect(); return b.height > 0 && b.height < 44; }).map((n) => n.className + ':' + n.textContent.slice(0, 20) + Math.round(n.getBoundingClientRect().height)).slice(0, 3)`);
      check(small.length === 0, `${w} ${r}: small target ${small}`);
      const names = await p.eval(`(() => {
        const ids = [...document.querySelectorAll('[id]')].map((n) => n.id);
        const levels = [...document.querySelectorAll('h1, h2, h3')].map((n) => Number(n.tagName[1]));
        return {
          label: [...document.querySelectorAll('input, textarea')].filter((n) => !n.labels.length).length,
          twice: ids.length - new Set(ids).size,
          empty: [...document.querySelectorAll('button, a')].filter((n) => !n.textContent.trim()).length,
          jump: levels.filter((x, i) => i && x > levels[i - 1] + 1).length + (levels[0] === 1 ? 0 : 1),
        };
      })()`);
      check(Object.values(names).every((x) => x === 0), `${w} ${r}: names ${JSON.stringify(names)}`);
      await clean(`${w} ${r}`);
    }
    // The ticket after comparing, and a card after opening.
    await route('#/bileti');
    await click('შეადარე');
    const wide = await p.eval('document.documentElement.scrollWidth - innerWidth');
    check(wide <= 0, `${w} compare: too wide by ${wide}`);
    await p.eval('localStorage.clear()');
  }
}

if (part === 'play') {
  await p.size(390, 800);
  await p.goto(FILE);
  await p.eval('localStorage.clear()');
  await p.goto(FILE);
  check((await text('.questions li')).length === 15, 'fifteen questions');
  check((await text('.done')).length === 0, 'nothing begun yet');

  // Listing: two at once, a wrong word, the same again, the rest shown, one claimed.
  await route('#/2/list');
  await type('ფორმირება, შტორმი');
  check((await text('.slots .right')).length === 2, 'two found');
  await type('კონვერგენცია');
  check((await text('.said'))[0].startsWith('ვერ ამოვიცანი'), 'unknown word is said');
  await press(ADD);
  check((await text('.said'))[0].startsWith('ჯერ ველში დაწერე'), 'an empty field is answered');
  await write('შტორმი');
  for (const kind of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type: kind, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  }
  check((await text('.said'))[0].startsWith('უკვე გაქვს'), 'the same again is said');
  check((await active()).startsWith('INPUT'), 'the cursor stays in the field');
  await click('მაჩვენე დარჩენილი');
  check((await text('.slots .missed')).length === 3, 'three missed');
  check((await text('.score'))[0] === 'ჩამოთვალე 5-დან 2.', 'result 2 of 5');
  await p.eval(`document.querySelector('.slots input').click()`);
  check((await text('.score'))[0] === 'ჩამოთვალე 5-დან 3.', 'claimed point counts');
  let s = await saved();
  check(s.q[2].list.ok === 3 && s.q[2].list.of === 5 && s.q[2].list.run === 0, 'listing is kept');
  await click('თავიდან');
  check((await text('.slots .empty')).length === 5, 'again from the start');
  await type('დაშლა; ნორმირება; შესრულება; შტორმი; ფორმირება');
  check((await text('.score'))[0] === 'ჩამოთვალე 5-დან 5.', 'all five close the list');
  s = await saved();
  check(s.q[2].list.run === 1, 'a full list counts as a day');

  // Two lists in one question: the result comes after the second.
  await route('#/3/list');
  await click('მაჩვენე დარჩენილი');
  check((await text('.score'))[0] === '' && !(await saved()).q[3], 'no result after the first list');
  await click('შემდეგი: 3 სტადია');
  await type('დასაწყისი, რაუნდები, დასრულება');
  check((await text('.score'))[0] === 'ჩამოთვალე 10-დან 3.', 'both lists are counted');
  check((await active()) === 'P:ჩამოთვალე 10-დან 3.', 'the focus is on the result');
  await p.eval(`document.querySelector('.slots input').click()`);
  check((await saved()).q[3].list.ok === 4, 'a claim in the first list counts too');
  check((await text('.slots .missed')).length === 6, 'six stay missed');

  // Explaining: the missed point comes back, the own example is kept.
  await route('#/2/say');
  await click('შეადარე');
  await p.eval(`(() => { const a = document.querySelector('.card textarea'); a.value = 'ჩემი <b>მაგალითი</b>'; a.dispatchEvent(new Event('input')); })()`);
  await click('კიდევ გავიმეორებ');
  for (let i = 0; i < 4; i += 1) {
    await click('შეადარე');
    await click('ვიცოდი');
  }
  check((await text('.card .note'))[0].includes('სცადე ხელახლა'), 'the missed point returns');
  check((await text('.card h2'))[0].startsWith('ფორმირება'), 'it is the same point');
  await click('შეადარე');
  await click('ვიცოდი');
  check((await text('.score'))[0] === 'პირველივე ცდაზე იცოდი 5-დან 4.', 'first try is counted');
  s = await saved();
  check(s.q[2].say.ok === 4 && s.own['2.0.0'] === 'ჩემი <b>მაგალითი</b>', 'explaining and the own example are kept');
  await route('#/2/read');
  check((await text('.example')).some((t) => t === 'შენი მაგალითი: ჩემი <b>მაგალითი</b>'), 'own example is shown as plain text');

  // Examples: a wrong choice is explained and comes back.
  await route('#/7/example');
  const right = `(() => {
    const data = JSON.parse(document.getElementById('data').textContent);
    const shown = document.querySelector('blockquote p:last-child').textContent;
    return data.flatMap((q) => q.groups).flatMap((g) => g.items).find((i) => i.alone === shown).name;
  })()`;
  const choose = (wrong) => p.eval(`(() => {
    const name = ${right};
    const b = [...document.querySelectorAll('.choice')].find((x) => (x.textContent === name) !== ${wrong});
    b.click();
    return name;
  })()`);
  const first = await choose(true);
  check((await text('[role=status] strong'))[0] === `არა, ეს არის: ${first}.`, 'the right point is named');
  check((await text('.tag')).length === 2, 'right and own answer are marked with words');
  check((await active()) === 'BUTTON:შემდეგი', 'focus on the next button');
  await click('შემდეგი');
  for (let i = 0; i < 4; i += 1) {
    await choose(false);
    await click('შემდეგი');
  }
  check((await text('.card .note'))[0] === 'ეს შეგეშალა, სცადე ხელახლა.', 'the wrong one returns');
  await choose(false);
  await click('შემდეგი');
  check((await text('.score'))[0] === 'პირველივე ცდაზე სწორია 5-დან 4.', 'examples are counted');

  // Ticket: the text survives a reload, marks give points, the result is kept.
  await route('#/bileti');
  check((await text('section h2')).length === 3, 'three questions');
  await p.eval(`(() => { const a = document.querySelector('section textarea'); a.value = 'ჩემი პასუხი'; a.dispatchEvent(new Event('input')); })()`);
  await again('#/bileti');
  check((await p.eval(`document.querySelector('section textarea').value`)) === 'ჩემი პასუხი', 'the answer survives a reload');
  await click('შეადარე');
  await p.eval(`document.querySelectorAll('section:first-of-type fieldset').forEach((f) => f.querySelectorAll('input')[2].click())`);
  await p.eval(`document.querySelectorAll('section:nth-of-type(2) fieldset').forEach((f) => f.querySelectorAll('input')[1].click())`);
  check((await text('section .score')).join('|') === 'სავარაუდო ქულა: 10 / 10|სავარაუდო ქულა: 5 / 10|სავარაუდო ქულა: 0 / 10', 'points by the marks');
  check((await text('main > .score'))[0] === 'სულ: 15 / 30', 'the sum');
  await click('შეინახე შედეგი');
  check((await text('.question'))[0].startsWith('მოუნიშნავი დაგრჩა'), 'unmarked points are asked about');
  check((await active()) === 'BUTTON:არა', 'the safe answer has the focus');
  await click('არა');
  check((await saved()).ticket !== null && (await text('.question')).length === 0, 'no keeps the ticket');
  await click('სხვა ბილეთი');
  check((await text('.question'))[0].startsWith('ეს ბილეთი'), 'a begun ticket is not thrown away silently');
  await click('არა');
  await click('შეინახე შედეგი');
  await click('კი');
  await p.eval('new Promise((r) => setTimeout(r, 60))');
  check((await text('h2'))[0] === 'შენი ბილეთები' && (await text('ul li'))[0].endsWith('15 / 30'), 'the result is on the start page');
  check(/^[0-9]+ [ა-ჰ]+: საკითხები /.test((await text('ul li'))[0]), 'the date is Georgian');
  check((await saved()).ticket === null && (await saved()).results.length === 1, 'the ticket is closed');
  check((await text('.questions li'))[1].includes('ჩამოთვლა 5/5განმარტება 4/5'), 'the start page shows the steps');

  // Another day: what is due stands on top.
  await p.eval(`(() => { const s = JSON.parse(localStorage.getItem('jgufi-finaluri-15')); s.q[2].list.day = '2026-12-01'; localStorage.setItem('jgufi-finaluri-15', JSON.stringify(s)); })()`);
  await again('');
  check((await text('.today'))[0] === 'დღეს გაიმეორე: 2. ტაკმენის მოდელი', 'due question on top');

  // A browser that keeps nothing says so and still works.
  const block = await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `Storage.prototype.setItem = () => { throw new Error('full'); };` });
  await again('');
  check((await text('.note')).pop().startsWith('აქ შედეგები არ ინახება'), 'says that nothing is kept');
  await route('#/2/list');
  await type('ფორმირება');
  check((await text('.slots .right')).length === 1, 'works without storage');
  await p.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: block.identifier });
  await again('');

  // Broken storage must not stop the page.
  await p.eval(`localStorage.setItem('jgufi-finaluri-15', '{broken')`);
  await again('');
  check((await text('.questions li')).length === 15, 'opens with a broken store');

  // The Back button of the browser goes to the step before.
  await route('#/2/list');
  await route('#/2/say');
  await p.eval('history.back(); new Promise((r) => setTimeout(r, 100))');
  check((await text('.step[aria-current]'))[0] === 'ჩამოთვალე', 'Back returns to the list');
}

if (part === 'all') {
  await p.size(900, 1000);
  await p.goto(FILE);
  await p.eval('localStorage.clear()');
  await p.goto('about:blank');
  await p.goto(FILE);
  // Runs inside the page, so that hundreds of clicks take a second.
  await p.eval(`window.T = {
    data: JSON.parse(document.getElementById('data').textContent),
    named: (label) => [...document.querySelectorAll('main button, main a')].find((n) => n.textContent.trim().startsWith(label)),
    quiz(right) {
      let asked = 0;
      while (document.querySelector('.choice') && asked < 40) {
        const shown = document.querySelector('blockquote p:last-child').textContent;
        const item = T.data.flatMap((q) => q.groups).flatMap((g) => g.items).find((i) => i.alone === shown);
        const choices = [...document.querySelectorAll('.choice')];
        const again = document.querySelector('.card .note').textContent.includes('ხელახლა');
        choices.find((c) => (c.textContent === item.name) === (right || again)).click();
        T.named('შემდეგი').click();
        asked += 1;
      }
      return asked;
    },
    say(right) {
      let shown = 0;
      while (T.named('შეადარე') && shown < 40) {
        const again = document.querySelector('.card .note').textContent.includes('ხელახლა');
        T.named('შეადარე').click();
        T.named(right || again ? 'ვიცოდი' : 'კიდევ გავიმეორებ').click();
        shown += 1;
      }
      return shown;
    },
    list(right) {
      for (let next = true; next;) {
        if (right) {
          const input = document.querySelector('.add input');
          const g = document.querySelectorAll('section').length - 1;
          input.value = T.data.find((q) => String(q.n) === location.hash.split('/')[1]).groups[g].items.map((i) => i.name.replace(/[,;]/g, ' ')).join('; ');
          T.named('დამატება').click();
        } else {
          T.named('მაჩვენე დარჩენილი').click();
        }
        next = T.named('შემდეგი: ');
        if (next) {
          next.click();
        }
      }
    },
  }; 1`);
  const data = await p.eval('T.data.map((q) => ({ n: q.n, all: q.groups.flatMap((g) => g.items).length, quiz: q.groups.flatMap((g) => g.items).filter((i) => i.quiz).length }))');
  for (const right of [true, false]) {
    for (const q of data) {
      const where = `${q.n}, ${right ? 'all right' : 'all wrong'}`;
      const good = (n) => (right ? n : 0);
      await route(`#/${q.n}/list`);
      await p.eval(`T.list(${right})`);
      check((await text('.score'))[0] === `ჩამოთვალე ${q.all}-დან ${good(q.all)}.`, `${where}: list ${await text('.score')}`);
      await clean(`${where}, list`);
      await route(`#/${q.n}/say`);
      check((await p.eval(`T.say(${right})`)) === q.all * (right ? 1 : 2), `${where}: cards`);
      check((await text('.score'))[0] === `პირველივე ცდაზე იცოდი ${q.all}-დან ${good(q.all)}.`, `${where}: say ${await text('.score')}`);
      await clean(`${where}, say`);
      await route(`#/${q.n}/example`);
      check((await p.eval(`T.quiz(${right})`)) === q.quiz * (right ? 1 : 2), `${where}: examples`);
      check((await text('.score'))[0] === `პირველივე ცდაზე სწორია ${q.quiz}-დან ${good(q.quiz)}.`, `${where}: example ${await text('.score')}`);
      check((await text('.card li')).length === q.quiz - good(q.quiz), `${where}: the list of mistakes`);
      await clean(`${where}, example`);
      await click('თავიდან');
      check((await text('.card .note'))[0] === `1 / ${q.quiz}`, `${where}: starts again`);
    }
    await route('#/magalitebi');
    await p.eval(`T.quiz(${right})`);
    check((await text('.score'))[0] === `პირველივე ცდაზე სწორია 10-დან ${right ? 10 : 0}.`, 'ten mixed examples');
    await clean('mixed examples');
    await route('#/');
    await clean('start page');
    // A ticket with every point marked is kept without a question.
    await route('#/bileti');
    await click('შეადარე');
    await clean('ticket');
    await p.eval(`document.querySelectorAll('fieldset').forEach((f) => f.querySelectorAll('input')[${right ? 2 : 0}].click())`);
    await click('შეინახე შედეგი');
    await wait(60);
    check((await text('ul li'))[0].endsWith(right ? ' 30 / 30' : ' 0 / 30'), `ticket ${await text('ul li')}`);
    await clean('start page after a ticket');
  }
}

if (part === 'frame') {
  const inner = await (/^https?:/.test(TARGET) ? fetch(TARGET).then((r) => r.text()) : readFile(TARGET, 'utf8'));
  const outer = '<!doctype html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" src="/inner"></iframe>';
  const server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(request.url === '/inner' ? inner : outer);
  });
  await new Promise((ok) => {
    server.listen(0, '127.0.0.1', ok);
  });
  await p.size(900, 1000);
  await p.goto(`http://127.0.0.1:${server.address().port}/`);
  const { frameTree } = await send('Page.getFrameTree');
  world = worlds.get(frameTree.childFrames[0].frame.id);
  check((await text('.questions li')).length === 15, 'the page opens inside another page');
  check((await text('.note')).pop().startsWith('აქ შედეგები არ ინახება'), 'says that nothing is kept there');
  await press(`document.querySelector('.questions a[href="#/2/read"]')`);
  await wait(100);
  await press(`document.querySelectorAll('.step')[1]`);
  await wait(100);
  await type('ფორმირება');
  check((await text('.slots .right')).length === 1, 'the button adds the point');
  await write('შტორმი');
  for (const kind of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type: kind, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  }
  check((await text('.slots .right')).length === 2, 'Enter adds the point');
  await click('მაჩვენე დარჩენილი');
  await press(`document.querySelector('.slots input')`);
  check((await text('.score'))[0] === 'ჩამოთვალე 5-დან 3.', 'ticking works');
  server.close();
}

check(p.errors.length === 0, `script errors: ${p.errors}`);
console.log(part, sizes.join(' '), bad.length ? 'PROBLEMS' : 'ok');
bad.forEach((b) => console.log('  ' + b));
browser.kill();
process.exit(bad.length ? 1 : 0);
