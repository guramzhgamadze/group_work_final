// Usage: node build.js   (page.html + style.css + data.json + logic.js + app.js -> ../index.html)
const fs = require('node:fs');
const path = require('node:path');

const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/\r\n/g, '\n').trimEnd();

function build() {
  const logic = read('logic.js');
  const parts = {
    '/*STYLE*/': read('style.css'),
    '/*DATA*/': read('data.json').replaceAll('</', '<\\/'),
    '/*LOGIC*/': logic.slice(0, logic.indexOf('if (typeof module')).trimEnd(),
    '/*APP*/': read('app.js'),
  };
  let page = read('page.html');
  for (const [mark, text] of Object.entries(parts)) {
    if (page.split(mark).length !== 2) {
      throw new Error(`${mark} must stand once in page.html`);
    }
    page = page.replace(mark, () => text);
  }
  return `${page}\n`;
}

module.exports = { build };

if (require.main === module) {
  const page = build();
  fs.writeFileSync(path.join(__dirname, '..', 'index.html'), page);
  console.log(`index.html: ${Buffer.byteLength(page)} bytes`);
}
