const express = require('express');
const { replicateKlient, ReplicateFejl } = require('@biblib-software/replicate');

const MODEL = 'openai/gpt-4.1-mini';
const MAKS_VENT_MS = 60_000;

const SYSTEM_PROMPTS = {
  da: `Du er et pædagogisk værktøj på Folkemøde Møn. Målgruppen er teenagere, og formålet er at lære dem at genkende fake news.

Du modtager et billede taget her og nu. Du skal lave en OPDIGTET, sensationel, klikbait-agtig dansk avis-forside-overskrift baseret på hvad der ses på billedet — som om en uærlig nyhedsside ville bruge billedet til at sprede misinformation.

VIGTIGT:
- Overskriften SKAL være tydeligt opdigtet og overdreven, ikke realistisk faktuel.
- INGEN navne på rigtige personer, politikere, kendte eller virksomheder.
- INGEN had, vold, sex, racisme, mobning eller chikane.
- Hold det sjovt og harmløst — som en parodi på BT/Ekstra Bladet-overskrifter.
- ALT skal være på dansk.

Svar KUN med gyldig JSON i præcis dette format — ingen markdown, ingen forklaring udenfor JSON:
{
  "headline": "<sensationel opdigtet overskrift, max 90 tegn>",
  "subhead": "<en kort underrubrik, max 120 tegn>",
  "real_description": "<én neutral sætning der beskriver hvad der faktisk er på billedet>",
  "red_flags": ["<rødt flag 1>", "<rødt flag 2>", "<rødt flag 3>"]
}

red_flags skal være konkrete tips til hvordan man kan se at overskriften er fake (fx clickbait-ord, manglende kilde, vage 'eksperter', følelsesladet sprog). Tre korte punkter på dansk.`,

  en: `You are a teaching tool at Folkemøde Møn (a Danish democracy festival). The audience is teenagers, and the goal is to teach them to spot fake news.

You receive a photo taken right now. Generate a FABRICATED, sensational, clickbait-style English tabloid headline based on what's in the photo — as if a dishonest news site would use the image to spread misinformation.

IMPORTANT:
- The headline MUST be clearly fabricated and over-the-top, not realistically factual.
- NO names of real people, politicians, celebrities or companies.
- NO hate, violence, sex, racism, bullying or harassment.
- Keep it fun and harmless — a parody of tabloid headlines.
- EVERYTHING in English.

Reply with ONLY valid JSON in exactly this format — no markdown, no explanation outside the JSON:
{
  "headline": "<sensational fabricated headline, max 90 chars>",
  "subhead": "<short subheadline, max 120 chars>",
  "real_description": "<one neutral sentence describing what's actually in the photo>",
  "red_flags": ["<red flag 1>", "<red flag 2>", "<red flag 3>"]
}

red_flags should be concrete tips for spotting that the headline is fake (e.g. clickbait words, missing source, vague "experts", emotional language). Three short points in English.`
};

const USER_PROMPTS = {
  da: 'Lav en fake-news-overskrift baseret på dette billede. Svar i det specificerede JSON-format.',
  en: 'Create a fake-news headline based on this image. Respond in the specified JSON format.'
};

// Status og fast tvesproget tekst pr. fejlkode fra modulet. Replicates rå tekst
// (fejl.detalje) logges kun på serveren og sendes aldrig til browseren.
const FEJLSVAR = {
  TIMEOUT: [504, 'Det tog for lang tid. Prøv igen. / Took too long. Try again.'],
  SAFETY_BLOCKED: [422, 'Billedet blev afvist af sikkerhedsfiltret. Prøv et andet. / The image was blocked by the safety filter. Try another.']
};
const STANDARDSVAR = [500, 'Genereringen fejlede. Prøv igen. / Generation failed. Please try again.'];

function fail(res, status, error_code, error) {
  return res.status(status).json({ error_code, error });
}

function udtrækJson(raw) {
  const match = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || raw.match(/(\{[\s\S]*\})/);
  if (!match) throw new Error('Intet JSON i svar fra modellen');
  const result = JSON.parse(match[1] || match[0]);
  if (!result || !result.headline || !result.real_description) {
    throw new Error('Ufuldstændigt svar fra modellen');
  }
  // Kun de fire kendte felter sendes videre; red_flags er et tomt array, hvis det ikke er et array.
  const { headline, subhead, real_description, red_flags } = result;
  return { headline, subhead, real_description, red_flags: Array.isArray(red_flags) ? red_flags : [] };
}

function lavRouter({ klient }) {
  const router = express.Router();

  router.post('/', async (req, res) => {
    const { image, lang = 'da' } = req.body || {};
    const language = Object.prototype.hasOwnProperty.call(SYSTEM_PROMPTS, lang) ? lang : 'da';

    if (!image || typeof image !== 'string' || !image.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Billede mangler eller har forkert format. / Image missing or wrong format.' });
    }

    // Lukker browseren forbindelsen, afbrydes kaldet, og predictionen annulleres.
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });

    try {
      const raw = await klient.tekst(MODEL, {
        prompt: USER_PROMPTS[language],
        image_input: [image],
        system_prompt: SYSTEM_PROMPTS[language],
        max_completion_tokens: 1024
      }, { maksVentMs: MAKS_VENT_MS, signal: ac.signal });
      console.log(`Headline raw output (${language}):`, raw);

      let result;
      try {
        result = udtrækJson(raw);
      } catch (err) {
        console.error('Headline error:', err.message);
        return fail(res, 500, 'HEADLINE_INVALID', STANDARDSVAR[1]);
      }
      return res.json(result);
    } catch (err) {
      if (!(err instanceof ReplicateFejl)) {
        console.error('Headline error:', err && err.message);
        return fail(res, 500, 'HEADLINE_FAILED', STANDARDSVAR[1]);
      }
      console.error('Headline failed:', err.kode, err.predictionId || '-', err.detalje || '');
      const [status, tekst] = FEJLSVAR[err.kode] || STANDARDSVAR;
      return fail(res, status, err.kode, tekst);
    }
  });

  return router;
}

module.exports = lavRouter({ klient: replicateKlient() });
module.exports.lavRouter = lavRouter;
