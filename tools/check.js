// Usage: node check.js            every check, exit code 1 if something is wrong
//        node check.js --plant    the same with planted errors: every one of them must be caught
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('./build.js');
const L = require('./logic.js');

const PLANTS = ['key', 'avoid', 'lost', 'hidden', 'stale'];
if (process.argv[2] === '--plant') {
  const missed = PLANTS.filter((name) => spawnSync(process.execPath, [__filename, name]).status === 0);
  console.log(missed.length ? `NOT CAUGHT: ${missed.join(', ')}` : `all ${PLANTS.length} planted errors are caught`);
  process.exit(missed.length ? 1 : 0);
}

const plant = process.argv[2];
const Q = JSON.parse(fs.readFileSync(path.join(__dirname, 'data.json'), 'utf8'));
let page = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
if (plant === 'key') {
  Q[1].groups[0].items[2].keys = [['ფორმირ']];
}
if (plant === 'avoid') {
  Q[5].groups[0].items[3].avoid = [0, 1, 2, 4, 5, 6];
}
if (plant === 'lost') {
  Q[14].groups[0].items.pop();
}
if (plant === 'hidden') {
  page = page.replace('ფინალურის', `ფინალუ${String.fromCharCode(0xad)}რის`);
}
if (plant === 'stale') {
  page = page.replace('ფინალურის 15 საკითხი', 'ფინალურის 14 საკითხი');
}
const group = (n, g) => Q[n - 1].groups[g].items;
const none = new Set();
const bad = [];

// 1. The full name of a point, and its short form from page 1 of the Word file, name that point and no other.
const SHORT = {
  '1.0': 'შესავალი → იდეები სიჩუმეში → ჩამოთვლა → გარკვევა → რანჟირება → დასკვნა',
  '2.0': 'ფორმირება → შტორმი → ნორმირება → შესრულება → დაშლა',
  '3.0': 'კონტექსტი → სტუმართმოყვარე სივრცე → მნიშვნელოვანი საკითხები → ყველას წვლილი → პერსპექტივების გაერთიანება → ერთად მოსმენა → ვიზუალური წარმოდგენა',
  '3.1': 'დასაწყისი → რაუნდები → დასრულება',
  '4.0': 'ვინც მოვიდა → რაც მოხდა → როცა დაიწყო → როცა დამთავრდა → კანონი',
  '4.1': 'წინადადებათა ბაზარი → პარალელური ჯგუფები → კონვერგენცია',
  '5.0': 'ფურცლები → საწყისი კითხვა → მოსმენა და მიღება → „ამოქაჩვა“ → რეფლექსია → ჩაწერა → განსხვავებული აზრის დაცვა → დრო → შეჯამება',
  '6.0': 'დადებითი ყველგან → ფოკუსი → ვერსიები → ენა → კითხვა → წარსული → საუკეთესო',
  '6.1': 'კვლევა → ოცნება → დიზაინი → დანიშნულება',
  '7.0': 'კონსტრუქციულობა → სიმულტანურობა → პოეტიკა → წინასწარ ტკბობა და წინასწარმეტყველება → პოზიტიურობა',
  '8.0': 'მოკლე წარდგენა + გაცნობა → 3–5-წუთიანი შესავალი + გაცნობა → ხანგრძლივი შესავალი + შინაარსი → მოკლე განმარტება + შინაარსი → მოკლე განმარტება + წყვილები → მოკლე განმარტება + წინადადებები → პირდაპირ გაცნობა → უჩვეულო გახსნა',
  '9.0': 'წინასწარ დასახელებული სიტყვა ან ციფრი → სიტყვა ან ფრაზა → კომენტარი',
  '9.1': 'კომფორტი → ფოკუსირება → ინფორმაცია → ფოკუსის შეცვლა → ჩუმი წევრები → გაღრმავება → სავარჯიშოს განხილვა → შეჯამება',
  '10.0': 'კომფორტი → „ყინულის გალღობა“ → განხილვა → თემის დასრულება → გარკვეული წევრების დაწყვილება → წამყვანი და წევრი → ფორმატის შეცვლა → დრო წამყვანისთვის',
  '11.0': 'წინადადების დასრულება → სია → წერილობითი პასუხი → დღიური',
  '12.0': 'საკუთარი გამოცდილება → დამახსოვრება → ყველას ჩართვა → ამოძრავება → არავერბალური გამოხატვა',
  '12.1': 'ადგილების გაცვლა → თავისუფალი მოძრაობა → კონტინუუმი → მიზნისკენ წინსვლა → გრძნობა სხეულით → ოჯახის ქანდაკება',
  '13.0': 'პირველი შთაბეჭდილება → ზედსართავები → საუბარი წევრზე → „სიძლიერით დაბომბვა“ → სურვილები → მეტაფორა → წერილობითი → „ყველაზე მეტად – ნაკლებად“',
  '14.0': 'თემა → პიროვნული სიღრმე → ჯგუფის პროცესი',
  '14.1': 'რაუნდი → წყვილები ან ტრიადები → წერა → საერთო ჯგუფი → კომბინაცია',
  '15.0': 'შეჯამება → ზრდის შეფასება → დაუმთავრებელი საქმე → ცვლილებების გეგმა → უკუკავშირი → დამშვიდობება',
};
let tried = 0;
const lists = Q.flatMap((q) => q.groups.map((g, i) => [`${q.n}.${i}`, g.items]));
for (const [id, items] of lists) {
  const short = SHORT[id].split(' → ');
  assert.strictEqual(short.length, items.length, id);
  items.forEach((item, i) => {
    for (const text of [item.name, short[i]]) {
      tried += 1;
      const r = L.recognise(items, text, none);
      if (!r || r.item !== item) {
        bad.push(`${id}: „${text}“ → ${r ? r.item.name : 'nothing'}`);
      }
    }
  });
}

// 2. A slip of the finger, a different list and an empty line.
const says = (n, g, text, done = none) => {
  const r = L.recognise(group(n, g), text, done);
  return r && (r.again ? 'again ' : '') + r.item.id;
};
const expect = [
  [says(2, 0, 'ნორმრება'), '2.0.2'],
  [says(2, 0, 'ფორმრება'), '2.0.0'],
  [says(2, 0, 'შტორმინგი'), '2.0.1'],
  [says(2, 0, 'Storming'), '2.0.1'],
  [says(2, 0, 'პერფორმინგი'), '2.0.3'],
  [says(6, 1, 'Dream'), '6.1.1'],
  [says(2, 0, 'კონვერგენცია'), null],
  [says(2, 0, 'ჯგუფი'), null],
  [says(15, 0, 'წვეულება'), null],
  [says(4, 0, ''), null],
  [says(12, 1, 'მიზანი'), '12.1.3'],
  [says(2, 0, 'შტორმი', new Set(['2.0.1'])), 'again 2.0.1'],
  [says(9, 0, 'ციფრის ან ფრაზის რაუნდი', new Set(['9.0.0'])), 'again 9.0.0'],
];
expect.forEach(([is, want], i) => is === want || bad.push(`case ${i}: ${is} instead of ${want}`));

// 3. Examples: the right point is there once, unfair neighbours never, at least three options.
for (const q of Q) {
  for (const g of q.groups) {
    g.items.forEach((item) => {
      if (!item.quiz) {
        return;
      }
      for (let k = 0; k < 60; k += 1) {
        const o = L.options(item, g);
        const ok = o.filter((x) => x === item).length === 1 && new Set(o).size === o.length && o.length >= 3 && o.length <= 4
          && !o.some((x) => item.avoid.includes(g.items.indexOf(x)));
        if (!ok) {
          bad.push(`options of ${item.id}: ${o.length}`);
          break;
        }
      }
    });
  }
}

// 4. Five tickets contain all fifteen questions; the sixth starts again.
let deck = [];
const seen = [];
for (let k = 0; k < 6; k += 1) {
  const r = L.draw(deck, Q.map((q) => q.n));
  deck = r.deck;
  seen.push(...r.ticket);
  assert.strictEqual(new Set(r.ticket).size, 3);
}
assert.strictEqual(new Set(seen.slice(0, 15)).size, 15);

// 5. Points and dates.
assert.strictEqual(L.estimate([2, 2, 2, 2], 4), 10);
assert.strictEqual(L.estimate([1, 1, 1, 1], 4), 5);
assert.strictEqual(L.estimate([0, 0, 0], 3), 0);
assert.strictEqual(L.estimate([2, 1, 0, 0, 0, 0, 0], 7), 2);
assert.strictEqual(L.dayKey(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
assert.strictEqual(L.daysBetween('2026-12-28', '2027-01-04'), 7);
let r = L.record(undefined, 5, 6, '2026-12-28');
assert.deepStrictEqual([r.run, L.dueIn(r, '2026-12-28'), L.dueIn(r, '2026-12-29')], [0, 1, 0]);
r = L.record(r, 6, 6, '2026-12-28');
assert.strictEqual(r.run, 1);
r = L.record(r, 6, 6, '2026-12-28');
assert.strictEqual(r.run, 1, 'the same day counts once');
r = L.record(r, 6, 6, '2026-12-29');
assert.deepStrictEqual([r.run, L.dueIn(r, '2026-12-29')], [2, 3]);
r = L.record(r, 6, 6, '2027-01-01');
assert.deepStrictEqual([r.run, L.dueIn(r, '2027-01-01')], [3, 7]);
r = L.record(r, 5, 6, '2027-01-08');
assert.strictEqual(r.run, 0);

// 6. The page: nothing lost, nothing invisible, nothing from outside, built from these sources.
const points = Q.flatMap((q) => q.groups.flatMap((g) => g.items));
if (Q.length !== 15 || points.length !== 118) {
  bad.push(`questions ${Q.length}, points ${points.length} instead of 15 and 118`);
}
points.forEach((item) => {
  if (![item.name, item.text, item.ex, item.alone, item.label].every((x) => x && x.trim())) {
    bad.push(`${item.id}: a name, a text or an example is missing`);
  }
});
if (/[\p{Cf}\p{Co}\p{Cn}]/u.test(page)) {
  bad.push('invisible characters in index.html');
}
if (/(?:src|href)="(?:https?:)?\/\//.test(page)) {
  bad.push('index.html loads something from outside');
}
if (page !== build()) {
  bad.push('index.html is not built from these sources: run node build.js');
}

console.log(`questions ${Q.length}, points ${points.length}, names tried ${tried}, problems ${bad.length}`);
bad.forEach((b) => console.log('  ' + b));
process.exit(bad.length ? 1 : 0);
