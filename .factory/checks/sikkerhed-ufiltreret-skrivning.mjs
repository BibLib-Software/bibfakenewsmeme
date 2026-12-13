// Genereret af software-factory — kør "factory ci anvend" for at opdatere.
// Lektie: en masseskrivning uden filter rammer hele tabellen (to gange ødelagt rigtige data).

export const id = 'sikkerhed-ufiltreret-skrivning';
export const beskrivelse = 'Prisma-masseskrivning (deleteMany/updateMany) uden where eller med tomt where';

const CALL_RE = /\.(deleteMany|updateMany)\s*\(/g;
const ALLOW = `factory-tillad: ${id}`;
const EMPTY_WHERE_RE = /\bwhere\s*:\s*\{\s*\}/;
// "where: …" eller shorthand "{ where }" / "{ where, … }". Ikke "whereabouts".
const WHERE_RE = /\bwhere\s*[:,}]/;

// Teksten mellem den åbnende parentes og dens partner. null, hvis den aldrig lukkes.
function argumentAt(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return text.slice(open + 1, i);
    }
  }
  return null;
}

function problem(arg) {
  const a = arg.trim();
  if (a === '') return 'kald uden argument';
  if (!a.startsWith('{')) return null; // en variabel kan ikke afgøres statisk
  if (EMPTY_WHERE_RE.test(a)) return 'tomt where';
  if (!WHERE_RE.test(a)) return 'intet where';
  return null;
}

export function check(files) {
  const fund = [];
  for (const { fil, tekst } of files) {
    const lines = tekst.split('\n');
    for (const match of tekst.matchAll(CALL_RE)) {
      const linje = tekst.slice(0, match.index).split('\n').length;
      if (lines[linje - 1].includes(ALLOW) || (lines[linje - 2] ?? '').includes(ALLOW)) continue;
      const arg = argumentAt(tekst, match.index + match[0].length - 1);
      const why = arg === null ? null : problem(arg);
      if (why) fund.push({ fil, linje, besked: `${match[1]}: ${why} — afgræns med et where, der ejes af koden` });
    }
  }
  return fund;
}
