// Functions without the page: tested in Node, inlined into the file by build_html.py.

function words(text) {
  return text
    .toLowerCase()
    .replace(/[^0-9a-zა-ჰ]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let corner = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, corner + (a[i - 1] === b[j - 1] ? 0 : 1));
      corner = above;
    }
  }
  return row[b.length];
}

// Does the typed word begin with the stem? With loose, one slip is forgiven in longer stems.
function fits(stem, word, loose) {
  if (word.startsWith(stem)) {
    return true;
  }
  if (!loose || stem.length < 5) {
    return false;
  }
  return [0, 1, -1].some((d) => distance(stem, word.slice(0, stem.length + d)) <= 1);
}

function weight(item, typed, loose) {
  return item.keys
    .filter((key) => key.every((stem) => typed.some((word) => fits(stem, word, loose))))
    .reduce((sum, key) => sum + key.join('').length, 0);
}

// The point that the typed text names: { item } or { item, again: true } or null.
function recognise(items, text, done) {
  const typed = words(text);
  for (const loose of [false, true]) {
    const found = items
      .map((item) => ({ item, w: weight(item, typed, loose) }))
      .filter((r) => r.w > 0)
      .sort((a, b) => b.w - a.w);
    if (found.length) {
      const best = found.filter((r) => r.w === found[0].w);
      const again = best.find((r) => done.has(r.item.id));
      return again ? { item: again.item, again: true } : { item: best[0].item };
    }
  }
  return null;
}

function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The right point and up to three others of the same list, without the ones that would also be fair.
function options(item, group, random = Math.random) {
  const wrong = group.items.filter((other, i) => other !== item && !item.avoid.includes(i));
  return shuffle([item, ...shuffle(wrong, random).slice(0, 3)], random);
}

// Three questions for a ticket; every question comes once before any comes twice.
function draw(deck, all, random = Math.random) {
  const rest = deck.length >= 3 ? deck.slice() : shuffle(all, random);
  return { ticket: rest.slice(0, 3).sort((a, b) => a - b), deck: rest.slice(3) };
}

// Our own estimate: an explained point counts in full, a point that is only named counts half.
function estimate(marks, total) {
  const sum = marks.reduce((s, m) => s + m / 2, 0);
  return Math.round((sum / total) * 20) / 2;
}

function dayKey(date) {
  const two = (x) => String(x).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
}

// run: on how many days in a row everything was right.
function record(before, ok, of, today) {
  const old = before ? before.run : 0;
  const counted = old > 0 && before.day === today;
  return { ok, of, day: today, run: ok < of ? 0 : old + (counted ? 0 : 1) };
}

// Days until the next repetition; 0 or less means today.
function dueIn(rec, today) {
  return [1, 1, 3, 7][Math.min(rec.run, 3)] - daysBetween(rec.day, today);
}

if (typeof module !== 'undefined') {
  module.exports = { words, distance, fits, recognise, shuffle, options, draw, estimate, dayKey, daysBetween, record, dueIn };
}
