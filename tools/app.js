const QUESTIONS = JSON.parse(document.getElementById('data').textContent);
const KEY = 'jgufi-finaluri-15';
const MIXED = 10;
const MARKS = ['გამომრჩა', 'მხოლოდ დავასახელე', 'განვმარტე ან მაგალითი მოვიყვანე'];
const STEPS = [
  ['read', 'წაიკითხე'],
  ['list', 'ჩამოთვალე'],
  ['say', 'განმარტე'],
  ['example', 'იცანი მაგალითი'],
];
const MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი',
  'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const main = document.getElementById('main');

// ---------- what is kept between visits ----------

let saved = { q: {}, own: {}, deck: [], ticket: null, results: [] };
try {
  saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
} catch {
  // Nothing readable was stored: start empty.
}
let kept = true;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    kept = false;
  }
}

function keepStep(q, step, before, ok, of) {
  saved.q[q.n] = { ...saved.q[q.n], [step]: record(before, ok, of, dayKey(new Date())) };
  save();
}

// ---------- small helpers ----------

// „condition && node“ gives false when there is nothing to show; the browser itself would print that word.
function present(kids) {
  return kids.flat(Infinity).filter((kid) => kid !== null && kid !== undefined && kid !== false);
}

function fill(node, ...kids) {
  node.replaceChildren(...present(kids));
}

function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('on')) {
      node.addEventListener(name.slice(2), value);
    } else if (typeof value === 'string') {
      node.setAttribute(name, value);
    } else {
      node[name] = value;
    }
  }
  node.append(...present(kids));
  return node;
}

function button(text, onclick, kind = '') {
  return h('button', { type: 'button', class: kind, onclick }, text);
}

function link(text, href, kind = 'button') {
  return h('a', { href, class: kind }, text);
}

function rich(text) {
  return text.split('**').map((part, i) => (i % 2 ? h('strong', {}, part) : part));
}

// Asks in the place of the buttons: confirm() does nothing where a page is shown inside another one.
function ask(row, text, yes) {
  const before = [...row.childNodes];
  const no = button('არა', () => {
    fill(row, before);
    before[0].focus();
  });
  fill(row, h('span', { class: 'question', role: 'alert' }, text), button('კი', yes), no);
  no.focus();
}

function comma(number) {
  return String(number).replace('.', ',');
}

function dayName(day) {
  const [, month, date] = day.split('-').map(Number);
  return `${date} ${MONTHS[month - 1]}`;
}

function title(text) {
  document.title = text;
  return h('h1', { tabindex: '-1' }, text);
}

function back() {
  return h('p', { class: 'back' }, link('← ყველა საკითხი', '#/', ''));
}

function cards(q) {
  return q.groups.flatMap((group) => group.items.map((item) => ({ q, group, item })));
}

function example(item) {
  return h('p', { class: 'example' }, h('b', {}, `${item.label}: `), item.ex);
}

function ownExample(item) {
  const id = `own-${item.id}`;
  const area = h('textarea', {
    id,
    rows: 2,
    oninput: () => {
      if (area.value.trim()) {
        saved.own[item.id] = area.value;
      } else {
        delete saved.own[item.id];
      }
      save();
    },
  }, saved.own[item.id] || '');
  return h('div', { class: 'field' }, h('label', { for: id }, 'შენი მაგალითი (შეინახება)'), area);
}

// ---------- start page ----------

function status(q) {
  const rec = saved.q[q.n];
  if (!rec) {
    return { due: false, parts: null };
  }
  const today = dayKey(new Date());
  const left = Math.min(...[rec.list, rec.say].filter(Boolean).map((r) => dueIn(r, today)));
  const when = left === 1 ? 'ხვალ' : `${left} დღეში`;
  return {
    due: left <= 0,
    parts: h('span', { class: 'done' },
      rec.list && h('span', {}, `ჩამოთვლა ${rec.list.ok}/${rec.list.of}`),
      rec.say && h('span', {}, `განმარტება ${rec.say.ok}/${rec.say.of}`),
      left <= 0 ? h('span', { class: 'due' }, 'დღეს გაიმეორე') : h('span', {}, `გაიმეორე ${when}`)),
  };
}

function home() {
  const due = QUESTIONS.filter((q) => status(q).due);
  const rows = QUESTIONS.map((q) => h('li', {}, h('a', { href: `#/${q.n}/${saved.q[q.n] ? 'list' : 'read'}` },
    h('span', { class: 'number' }, String(q.n)),
    h('span', { class: 'what' },
      h('span', { class: 'name' }, q.short),
      h('span', { class: 'count' }, q.groups.map((g) => g.count).join(', ')),
      status(q).parts))));
  const results = saved.results.slice(-5).reverse().map((r) => h('li', {},
    `${dayName(r.day)}: საკითხები ${r.qs.join(', ')} – ${comma(r.score)} / 30`));
  return [
    title('ფინალურის 15 საკითხი'),
    h('p', { class: 'lead' }, 'ჯგუფთან მუშაობის მეთოდები. ბილეთში 3 საკითხია, თითო 10 ქულა. ჩამონათვალი არ კმარა: ',
      'თითო პუნქტი განმარტე ან მაგალითი მოიყვანე.'),
    h('p', { class: 'row' },
      link(saved.ticket ? 'გააგრძელე ბილეთი' : 'საცდელი ბილეთი', '#/bileti', 'button main'),
      link(`${MIXED} მაგალითი ყველა საკითხიდან`, '#/magalitebi')),
    due.length > 0 && h('p', { class: 'today' }, h('b', {}, 'დღეს გაიმეორე: '),
      due.map((q, i) => [i ? ', ' : '', link(`${q.n}. ${q.short}`, `#/${q.n}/list`, '')])),
    h('ol', { class: 'questions' }, rows),
    results.length > 0 && [h('h2', {}, 'შენი ბილეთები'), h('ul', {}, results)],
    h('p', { class: 'note' }, 'ტექსტი კურსის ლექციებს მიჰყვება. „მაგალითი“ ლექციიდანაა ან, თუ გვერდი აწერია, ჯეიკობსის წიგნიდან ',
      '(Group Counseling, მე-7 გამოცემა). „ჩვენი მაგალითი“ ჩვენი შედგენილია.'),
    h('p', { class: 'note' }, kept
      ? 'შედეგები და შენი მაგალითები მხოლოდ ამ ბრაუზერში ინახება.'
      : 'აქ შედეგები არ ინახება: ფანჯრის დახურვისას დაიკარგება. ჩვეულებრივ ბრაუზერში გახსნილი შეინახავს.'),
  ];
}

// ---------- one question ----------

function question(q, step) {
  const view = { read: readStep, list: listStep, say: sayStep, example: exampleStep }[step] || readStep;
  return [
    back(),
    title(`${q.n}. ${q.title}`),
    h('nav', { 'aria-label': 'ნაბიჯები' }, STEPS.map(([id, name]) => {
      const a = link(name, `#/${q.n}/${id}`, 'step');
      if (id === step) {
        a.setAttribute('aria-current', 'page');
      }
      return a;
    })),
    view(q),
  ];
}

function readStep(q) {
  const blocks = q.read.map((b) => {
    if (b.k === 'p') {
      return h('p', {}, rich(b.t));
    }
    if (b.k === 'h') {
      return h('h2', {}, b.t);
    }
    if (b.k === 'b') {
      return h('ul', {}, b.items.map((x) => h('li', {}, h('strong', {}, x.b), ' ', rich(x.t))));
    }
    return h('ol', { class: 'points' }, q.groups[b.g].items.filter((item) => !item.law).map((item) => h('li', {},
      h('p', {}, h('strong', {}, `${item.name}. `), rich(item.text)),
      example(item),
      saved.own[item.id] && h('p', { class: 'example' }, h('b', {}, 'შენი მაგალითი: '), saved.own[item.id]))));
  });
  return h('div', { class: 'text' }, blocks,
    h('p', { class: 'row' }, link('ახლა ჩამოთვალე დაუხედავად', `#/${q.n}/list`, 'button main')));
}

function listStep(q) {
  const before = saved.q[q.n] && saved.q[q.n].list;
  const all = cards(q).length;
  const got = new Set();
  const out = h('div', {});
  const end = h('p', { class: 'score', role: 'status', tabindex: '-1' });

  function result() {
    keepStep(q, 'list', before, got.size, all);
    end.textContent = `ჩამოთვალე ${all}-დან ${got.size}.`;
  }

  function showGroup(g) {
    const group = q.groups[g];
    const rows = group.items.map(() => h('li', {}, h('span', { class: 'empty', 'aria-label': 'ცარიელი' }, '…')));
    const said = h('p', { class: 'said', role: 'status' });
    const input = h('input', {
      id: `in-${g}`,
      type: 'text',
      autocomplete: 'off',
      autocapitalize: 'off',
      enterkeyhint: 'done',
      onkeydown: (event) => {
        if (event.key === 'Enter') {
          check();
        }
      },
    });
    // No <form>: where the page is shown inside another one, sending a form is blocked and the button would be dead.
    const add = h('div', { class: 'add' },
      h('label', { for: `in-${g}` }, 'დაწერე პუნქტი'),
      h('div', { class: 'row' }, input, button('დამატება', check, 'main')));
    const show = button('მაჩვენე დარჩენილი', close);
    const section = h('section', {}, h('h2', {}, `გაიხსენე: ${group.count}`), h('ol', { class: 'slots' }, rows), add, said, show);

    function put(item) {
      got.add(item.id);
      fill(rows[group.items.indexOf(item)], h('span', { class: 'right' }, item.name));
    }

    function check() {
      const lines = input.value.split(/[,;]/).map((t) => t.trim()).filter(Boolean);
      if (!lines.length) {
        said.textContent = 'ჯერ ველში დაწერე, რომელი პუნქტი გაიხსენე.';
        input.focus();
        return;
      }
      const right = [];
      const again = [];
      const unknown = [];
      for (const text of lines) {
        const r = recognise(group.items, text, got);
        if (!r) {
          unknown.push(text);
        } else if (r.again) {
          again.push(r.item.name);
        } else {
          put(r.item);
          right.push(r.item.name);
        }
      }
      fill(
        said,
        right.length > 0 && h('span', { class: 'right' }, `სწორია: ${right.join(', ')}.`),
        again.length > 0 && h('span', {}, `უკვე გაქვს: ${again.join(', ')}.`),
        unknown.length > 0 && h('span', { class: 'missed' }, `ვერ ამოვიცანი: ${unknown.join(', ')}. სცადე სხვა სიტყვით.`),
      );
      input.value = '';
      input.focus();
      if (group.items.every((item) => got.has(item.id))) {
        close();
      }
    }

    function missedRow(item, i) {
      const tick = h('input', {
        type: 'checkbox',
        onchange: () => {
          if (tick.checked) {
            got.add(item.id);
          } else {
            got.delete(item.id);
          }
          label.className = tick.checked ? 'right' : 'missed';
          if (end.textContent) {
            result();
          }
        },
      });
      const label = h('label', { class: 'missed' }, tick, item.name);
      fill(rows[i], label);
    }

    function close() {
      add.remove();
      show.remove();
      said.textContent = group.items.every((item) => got.has(item.id)) ? '' : 'თუ რომელიმე მაინც დაასახელე, მონიშნე.';
      group.items.forEach((item, i) => {
        if (!got.has(item.id)) {
          missedRow(item, i);
        }
      });
      if (g + 1 < q.groups.length) {
        const more = button(`შემდეგი: ${q.groups[g + 1].count}`, () => {
          more.remove();
          showGroup(g + 1);
        }, 'main');
        section.append(more);
        more.focus({ preventScroll: true });
        return;
      }
      result();
      out.append(h('p', { class: 'row' }, link('ახლა განმარტე', `#/${q.n}/say`, 'button main'),
        button('თავიდან', () => out.parentNode.replaceWith(listStep(q)))));
      end.focus({ preventScroll: true });
    }

    out.insertBefore(section, end);
    if (g > 0) {
      input.focus();
    }
  }

  out.append(end);
  showGroup(0);
  return h('div', {}, h('p', { class: 'note' }, 'საკმარისია მთავარი სიტყვა, რამდენიმე პუნქტი მძიმით გამოყავი. თუ წერა არ გინდა, ',
    'ხმამაღლა თქვი, მერე დააჭირე „მაჩვენე დარჩენილს“ და მონიშნე, რაც დაასახელე.'), out);
}

function sayStep(q) {
  const before = saved.q[q.n] && saved.q[q.n].say;
  const queue = cards(q);
  const all = queue.length;
  const missed = new Set();
  const seen = new Set();
  const box = h('div', { class: 'card' });

  function answer(known) {
    const card = queue.shift();
    seen.add(card.item.id);
    if (!known) {
      missed.add(card.item.id);
      queue.push(card);
    }
    if (queue.length) {
      show(true);
    } else {
      finish();
    }
  }

  function show(move) {
    const { group, item } = queue[0];
    const again = seen.has(item.id);
    const head = h('h2', { tabindex: '-1' }, item.name);
    const task = h('p', {}, 'განმარტე შენი სიტყვებით და მოიყვანე მაგალითი. ხმამაღლა თქვი ან დაწერე, მერე შეადარე.');
    const open = button('შეადარე', () => {
      task.remove();
      open.replaceWith(
        h('p', {}, rich(item.text)),
        example(item),
        ownExample(item),
        h('p', { class: 'row' },
          button('ვიცოდი', () => answer(true), 'main'),
          button('კიდევ გავიმეორებ', () => answer(false))),
      );
      box.querySelector('.row button').focus({ preventScroll: true });
    }, 'main');
    fill(
      box,
      h('p', { class: 'note' }, `${group.title}. ${again ? 'ეს ვერ გაიხსენე, სცადე ხელახლა.' : `${seen.size + 1} / ${all}`}`),
      head,
      task,
      open,
    );
    if (move) {
      head.focus();
    }
  }

  function finish() {
    keepStep(q, 'say', before, all - missed.size, all);
    const head = h('p', { class: 'score', tabindex: '-1' }, `პირველივე ცდაზე იცოდი ${all}-დან ${all - missed.size}.`);
    fill(box, head, h('p', { class: 'row' },
      link('ახლა იცანი მაგალითი', `#/${q.n}/example`, 'button main'),
      button('თავიდან', () => box.replaceWith(sayStep(q)))));
    head.focus();
  }

  show(false);
  return box;
}

function exampleStep(q) {
  return quiz(() => cards(q).filter((c) => c.item.quiz), false);
}

function mixed() {
  const all = QUESTIONS.flatMap(cards).filter((c) => c.item.quiz);
  return [back(), title(`${MIXED} მაგალითი`), quiz(() => shuffle(all).slice(0, MIXED), true)];
}

function quiz(pick, named) {
  const queue = shuffle(pick());
  const all = queue.length;
  const missed = new Map();
  const seen = new Set();
  const box = h('div', { class: 'card' });

  function show(move) {
    const { q, group, item } = queue[0];
    const said = h('div', { role: 'status' });
    const head = h('h2', { tabindex: '-1' }, 'რომელ პუნქტს აჩვენებს ეს მაგალითი?');
    const choices = options(item, group).map((other) => {
      const b = button(h('span', {}, other.name), () => choose(other), 'choice');
      return { other, b };
    });

    function choose(other) {
      const right = other === item;
      queue.shift();
      seen.add(item.id);
      if (!right) {
        missed.set(item.id, { q, item });
        queue.push({ q, group, item });
      }
      for (const c of choices) {
        c.b.disabled = true;
        if (c.other === item) {
          c.b.className = 'choice is-right';
          c.b.append(h('span', { class: 'tag' }, 'სწორია'));
        } else if (c.other === other) {
          c.b.className = 'choice is-wrong';
          c.b.append(h('span', { class: 'tag' }, 'შენი პასუხი'));
        }
      }
      fill(said, h('p', {}, h('strong', {}, right ? 'სწორია. ' : `არა, ეს არის: ${item.name}. `), rich(item.text)));
      const next = button('შემდეგი', () => (queue.length ? show(true) : finish()), 'main');
      box.append(next);
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
    }

    fill(
      box,
      h('p', { class: 'note' }, seen.has(item.id) ? 'ეს შეგეშალა, სცადე ხელახლა.' : `${seen.size + 1} / ${all}`),
      head,
      h('p', { class: 'note' }, named ? `${q.n}. ${q.short}, ${group.title}` : group.title),
      h('blockquote', {}, group.setup && h('p', {}, group.setup), h('p', {}, item.alone)),
      h('div', { class: 'choices' }, choices.map((c) => c.b)),
      said,
    );
    if (move) {
      head.focus();
    }
  }

  function finish() {
    const head = h('p', { class: 'score', tabindex: '-1' }, `პირველივე ცდაზე სწორია ${all}-დან ${all - missed.size}.`);
    fill(
      box,
      head,
      missed.size > 0 && h('ul', {}, [...missed.values()].map(({ q, item }) => h('li', {},
        link(`${q.n}. ${q.short}`, `#/${q.n}/read`, ''), `: ${item.name}`))),
      h('p', { class: 'row' }, button('თავიდან', () => box.replaceWith(quiz(pick, named)), 'main'), link('ყველა საკითხი', '#/')),
    );
    head.focus();
  }

  show(false);
  return box;
}

// ---------- mock ticket ----------

function newTicket() {
  const r = draw(saved.deck, QUESTIONS.map((q) => q.n));
  saved.deck = r.deck;
  saved.ticket = { qs: r.ticket, text: {}, marks: {}, open: false };
  save();
}

function ticket() {
  if (!saved.ticket) {
    newTicket();
  }
  const t = saved.ticket;
  const qs = t.qs.map((n) => QUESTIONS.find((q) => q.n === n));
  const total = h('p', { class: 'score', role: 'status' });
  const scores = {};

  function count() {
    let sum = 0;
    for (const q of qs) {
      const items = cards(q);
      const score = estimate(items.map((c) => t.marks[c.item.id] || 0), items.length);
      scores[q.n].textContent = `სავარაუდო ქულა: ${comma(score)} / 10`;
      sum += score;
    }
    total.textContent = `სულ: ${comma(sum)} / 30`;
    return sum;
  }

  function point(item) {
    return h('fieldset', {},
      h('legend', {}, item.name),
      h('div', { class: 'marks' }, MARKS.map((name, value) => h('label', {},
        h('input', {
          type: 'radio',
          name: `m-${item.id}`,
          checked: t.marks[item.id] === value,
          onchange: () => {
            t.marks[item.id] = value;
            save();
            count();
          },
        }), name))),
      h('details', {}, h('summary', {}, 'განმარტება და მაგალითი'), h('p', {}, rich(item.text)), example(item)));
  }

  function compare(q) {
    scores[q.n] = h('p', { class: 'score' });
    return [
      q.groups.map((group) => [h('h3', {}, group.count), group.items.map(point)]),
      h('h3', {}, 'კიდევ რა უნდა თქვა'),
      h('ul', {}, q.extra.map((x) => h('li', {}, x))),
      scores[q.n],
    ];
  }

  function finish() {
    const store = () => {
      saved.results.push({ day: dayKey(new Date()), qs: t.qs, score: count() });
      saved.ticket = null;
      save();
      location.hash = '#/';
    };
    const left = qs.flatMap(cards).filter((c) => t.marks[c.item.id] === undefined).length;
    if (left) {
      ask(buttons, `მოუნიშნავი დაგრჩა ${left} პუნქტი, ისინი გამორჩენილად ჩაითვლება. შევინახო?`, store);
    } else {
      store();
    }
  }

  function other() {
    const start = () => {
      newTicket();
      go();
    };
    if (Object.keys(t.marks).length || Object.values(t.text).some((x) => x.trim())) {
      ask(buttons, 'ეს ბილეთი პასუხებიანად წაიშლება. ავიღო სხვა?', start);
    } else {
      start();
    }
  }

  const buttons = h('div', { class: 'row' }, t.open
    ? button('შეინახე შედეგი', finish, 'main')
    : button('შეადარე', () => {
      t.open = true;
      save();
      go();
    }, 'main'), button('სხვა ბილეთი', other));

  const page = [
    back(),
    title('საცდელი ბილეთი'),
    h('p', { class: 'lead' }, t.open
      ? ['თითო პუნქტზე მონიშნე, რა დაწერე. განმარტებული პუნქტი სრულად ითვლება, მხოლოდ დასახელებული ნახევრად. ',
        'ეს ჩვენი თვლაა და არა ლექტორის სკალა.']
      : 'დაწერე ფურცელზე ან აქ, დაუხედავად. მერე პუნქტ-პუნქტ შეადარე.'),
    qs.map((q) => {
      const id = `t-${q.n}`;
      const area = h('textarea', {
        id,
        rows: 6,
        oninput: () => {
          t.text[q.n] = area.value;
          save();
        },
      }, t.text[q.n] || '');
      return h('section', {}, h('h2', {}, `${q.n}. ${q.title}`),
        (!t.open || area.value) && h('div', { class: 'field' }, h('label', { for: id }, 'შენი პასუხი (თუ აქ წერ)'), area),
        t.open && compare(q));
    }),
    t.open && total,
    buttons,
  ];
  if (t.open) {
    count();
  }
  return page;
}

// ---------- which page ----------

function view() {
  const [, place = '', step = 'read'] = location.hash.split('/');
  const q = QUESTIONS.find((x) => String(x.n) === place);
  if (q) {
    return question(q, step);
  }
  if (place === 'bileti') {
    return ticket();
  }
  if (place === 'magalitebi') {
    return mixed();
  }
  return home();
}

function go() {
  fill(main, view());
  window.scrollTo(0, 0);
  main.querySelector('h1').focus({ preventScroll: true });
}

save();
fill(main, view());
window.addEventListener('hashchange', go);
