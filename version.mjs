// Записує у sw.js відбиток файлів застосунку. Запускати перед кожним комітом: без цього оновлення не дійде до телефона.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SW = new URL('sw.js', import.meta.url);
export const written = () => readFileSync(SW, 'utf8').match(/VERSION = '(\w*)'/)[1];
export function actual() {
  const files = readFileSync(SW, 'utf8').match(/FILES = \[(.*?)\]/s)[1].match(/'[^']+'/g).map((f) => f.slice(1, -1));
  const hash = createHash('sha256');
  for (const f of files) hash.update(readFileSync(new URL(f === './' ? 'index.html' : f, import.meta.url)));
  return hash.digest('hex').slice(0, 12);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(SW, readFileSync(SW, 'utf8').replace(/VERSION = '\w*'/, `VERSION = '${actual()}'`));
  console.log(written());
}
