const I18N = {
  da: {
    html_lang: 'da',
    camera_hint: 'Peg på noget — en ven, et bord, havnen',
    capture: '📸 Tag billede',
    switch_camera: 'Skift kamera',
    loading: 'AI\'en finder på en falsk nyhed…',
    flag: 'DAGENS FUP-NYT',
    fake_stamp: '⚠ FAKE',
    reveal: '🔍 Afslør sandheden',
    new_photo: 'Tag et nyt',
    save: '💾 Gem',
    tagline: 'Vordingborg Bibliotekerne vil have dig til at forholde dig til fakta',
    real_heading: 'Hvad så AI\'en faktisk?',
    flags_heading: 'Sådan kan du spotte fake news:',
    cta: 'Snak med en ven: Hvis du så denne overskrift på TikTok eller Snapchat — ville du have troet på den?',
    err_camera: 'Kunne ikke åbne kameraet: ',
    err_camera_not_ready: 'Kameraet er ikke klar endnu.',
    err_generic: 'Genereringen fejlede.'
  },
  en: {
    html_lang: 'en',
    camera_hint: 'Point at something — a friend, a table, the harbour',
    capture: '📸 Take photo',
    switch_camera: 'Switch camera',
    loading: 'AI is making up a fake headline…',
    flag: 'TODAY\'S FAKE NEWS',
    fake_stamp: '⚠ FAKE',
    reveal: '🔍 Reveal the truth',
    new_photo: 'Take a new one',
    save: '💾 Save',
    tagline: 'Vordingborg Libraries want you to engage with the facts',
    real_heading: 'What did the AI actually see?',
    flags_heading: 'How to spot fake news:',
    cta: 'Talk with a friend: If you saw this headline on TikTok or Snapchat — would you have believed it?',
    err_camera: 'Could not open the camera: ',
    err_camera_not_ready: 'Camera is not ready yet.',
    err_generic: 'Generation failed.'
  }
};

let currentLang = localStorage.getItem('fakenewscam_lang') || 'da';
if (!I18N[currentLang]) currentLang = 'da';

function t(key) {
  return I18N[currentLang][key] ?? key;
}

function applyI18n() {
  document.documentElement.lang = I18N[currentLang].html_lang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  const cta = document.getElementById('revealCta');
  if (cta) cta.textContent = t('cta');
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lang === currentLang);
  });
}

function setLang(lang) {
  if (!I18N[lang]) return;
  currentLang = lang;
  localStorage.setItem('fakenewscam_lang', lang);
  applyI18n();
}

document.addEventListener('DOMContentLoaded', () => {
  applyI18n();
  document.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => setLang(btn.dataset.lang));
  });
});
