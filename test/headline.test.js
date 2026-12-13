const test = require('node:test');
const assert = require('node:assert/strict');
const { ReplicateFejl } = require('@biblib-software/replicate');
const { lavRouter } = require('../routes/headline');

// Kalder routerens POST-handler direkte med en falsk klient — ingen HTTP.
function handler(klient) {
  const router = lavRouter({ klient });
  const lag = router.stack.find((l) => l.route && l.route.methods.post);
  return lag.route.stack[0].handle;
}

function falskRes() {
  const lyttere = {};
  const res = { statusKode: 200, krop: undefined, writableEnded: false, lyttere };
  res.on = (hændelse, fn) => { lyttere[hændelse] = fn; };
  res.status = (k) => { res.statusKode = k; return res; };
  res.json = (b) => { res.krop = b; res.writableEnded = true; return res; };
  return res;
}

const BILLEDE = 'data:image/jpeg;base64,AAAA';
const GYLDIGT = { headline: 'Måge stjæler pølse', subhead: 'Sub', real_description: 'En måge.', red_flags: ['a', 'b', 'c'] };

async function kald(klient, body = { image: BILLEDE, lang: 'da' }) {
  const res = falskRes();
  await handler(klient)({ body }, res);
  return res;
}

test('gyldigt JSON → 200 med de fire felter', async () => {
  const klient = { tekst: async () => '```json\n' + JSON.stringify(GYLDIGT) + '\n```' };
  const res = await kald(klient);
  assert.equal(res.statusKode, 200);
  assert.deepEqual(res.krop, GYLDIGT);
});

test('klienten kaldes med gpt-4.1-mini, billede og systemprompt på det valgte sprog', async () => {
  let kaldt;
  const klient = { tekst: async (model, input, valg) => { kaldt = { model, input, valg }; return JSON.stringify(GYLDIGT); } };
  await kald(klient, { image: BILLEDE, lang: 'en' });
  assert.equal(kaldt.model, 'openai/gpt-4.1-mini');
  assert.deepEqual(kaldt.input.image_input, [BILLEDE]);
  assert.equal(kaldt.input.max_completion_tokens, 1024);
  assert.ok(kaldt.input.system_prompt.startsWith('You are'));
  assert.equal(kaldt.valg.maksVentMs, 60_000);
});

test('manglende billede → 400, klienten kaldes ikke', async () => {
  let kaldt = false;
  const res = await kald({ tekst: async () => { kaldt = true; } }, { lang: 'da' });
  assert.equal(res.statusKode, 400);
  assert.equal(kaldt, false);
});

test('tekst uden JSON → 500 HEADLINE_INVALID', async () => {
  const res = await kald({ tekst: async () => 'Beklager, det kan jeg ikke.' });
  assert.equal(res.statusKode, 500);
  assert.deepEqual(res.krop, { error_code: 'HEADLINE_INVALID', error: 'Genereringen fejlede. Prøv igen.' });
});

test('ufuldstændigt JSON → 500 HEADLINE_INVALID', async () => {
  const res = await kald({ tekst: async () => '{"headline":"x"}' });
  assert.equal(res.statusKode, 500);
  assert.equal(res.krop.error_code, 'HEADLINE_INVALID');
});

for (const [kode, status] of [['TIMEOUT', 504], ['SAFETY_BLOCKED', 422], ['START_FAILED', 500]]) {
  test(`${kode} → ${status}, uden detail`, async () => {
    const klient = { tekst: async () => { throw new ReplicateFejl(kode, 'besked', { detalje: 'rå tekst fra Replicate' }); } };
    const res = await kald(klient);
    assert.equal(res.statusKode, status);
    assert.equal(res.krop.error_code, kode);
    assert.equal(typeof res.krop.error, 'string');
    assert.equal('detail' in res.krop, false);
    assert.ok(!JSON.stringify(res.krop).includes('rå tekst'));
  });
}

test('lukket forbindelse afbryder signal; efter svaret gør den ikke', async () => {
  let signal;
  let svar;
  const klient = { tekst: (m, i, valg) => { signal = valg.signal; return new Promise((r) => { svar = r; }); } };
  const res = falskRes();
  const p = handler(klient)({ body: { image: BILLEDE } }, res);
  assert.equal(signal.aborted, false);
  res.lyttere.close();
  assert.equal(signal.aborted, true);
  svar(JSON.stringify(GYLDIGT));
  await p;

  const res2 = falskRes();
  let signal2;
  await handler({ tekst: async (m, i, v) => { signal2 = v.signal; return JSON.stringify(GYLDIGT); } })({ body: { image: BILLEDE } }, res2);
  res2.lyttere.close();
  assert.equal(signal2.aborted, false);
});
