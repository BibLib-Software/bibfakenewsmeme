const video = document.getElementById('video');
const canvas = document.getElementById('hiddenCanvas');
const captureBtn = document.getElementById('captureBtn');
const switchBtn = document.getElementById('switchBtn');
const cameraError = document.getElementById('cameraError');
const cameraView = document.getElementById('cameraView');
const loadingView = document.getElementById('loadingView');
const resultView = document.getElementById('resultView');
const resultImg = document.getElementById('resultImg');
const headlineText = document.getElementById('headlineText');
const subheadText = document.getElementById('subheadText');
const realDescription = document.getElementById('realDescription');
const redFlags = document.getElementById('redFlags');
const revealPanel = document.getElementById('revealPanel');
const revealBtn = document.getElementById('revealBtn');
const newBtn = document.getElementById('newBtn');
const downloadBtn = document.getElementById('downloadBtn');

let stream = null;
let facingMode = 'environment';
let lastCapturedDataUrl = null;
let lastResult = null;

async function startCamera() {
  cameraError.hidden = true;
  if (stream) stream.getTracks().forEach(t => t.stop());
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 1280 }, height: { ideal: 1280 } },
      audio: false
    });
    video.srcObject = stream;
  } catch (err) {
    cameraError.textContent = t('err_camera') + err.message;
    cameraError.hidden = false;
  }
}

function showView(name) {
  cameraView.hidden = name !== 'camera';
  loadingView.hidden = name !== 'loading';
  resultView.hidden = name !== 'result';
}

function captureToDataUrl(maxDim = 1024) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) throw new Error(t('err_camera_not_ready'));

  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const w = Math.round(vw * scale);
  const h = Math.round(vh * scale);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.85);
}

async function generate() {
  cameraError.hidden = true;
  let dataUrl;
  try {
    dataUrl = captureToDataUrl();
  } catch (err) {
    cameraError.textContent = err.message;
    cameraError.hidden = false;
    return;
  }
  lastCapturedDataUrl = dataUrl;
  showView('loading');

  try {
    const r = await fetch('/api/headline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl, lang: currentLang })
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || t('err_generic'));

    lastResult = data;
    renderResult(data);
    showView('result');
  } catch (err) {
    showView('camera');
    cameraError.textContent = err.message;
    cameraError.hidden = false;
  }
}

function renderResult(data) {
  resultImg.src = lastCapturedDataUrl;
  headlineText.textContent = data.headline;
  subheadText.textContent = data.subhead || '';
  realDescription.textContent = data.real_description;
  redFlags.innerHTML = '';
  (data.red_flags || []).forEach(f => {
    const li = document.createElement('li');
    li.textContent = f;
    redFlags.appendChild(li);
  });
  revealPanel.hidden = true;
  revealBtn.disabled = false;
}

function downloadComposite() {
  const img = new Image();
  img.onload = () => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    const flagH = Math.round(h * 0.07);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 0, w, flagH);
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.round(flagH * 0.55)}px Impact, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('flag'), w / 2, flagH / 2);

    const subH = Math.round(h * 0.07);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, h - subH, w, subH);
    ctx.fillStyle = '#111';
    ctx.font = `italic ${Math.round(subH * 0.45)}px Georgia, serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncate(lastResult.subhead || '', 60), 16, h - subH / 2);

    const headlineFontSize = Math.round(h * 0.07);
    ctx.font = `900 ${headlineFontSize}px Impact, Helvetica, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const lines = wrap(ctx, (lastResult.headline || '').toUpperCase(), w - 40);
    const blockH = lines.length * headlineFontSize * 1.05 + 20;
    const blockY = h - subH - blockH - 4;
    ctx.fillStyle = 'rgba(0,0,0,0.78)';
    ctx.fillRect(0, blockY, w, blockH);
    ctx.fillStyle = '#fff';
    lines.forEach((ln, i) => {
      ctx.fillText(ln, w / 2, blockY + 10 + i * headlineFontSize * 1.05);
    });

    const a = document.createElement('a');
    a.href = c.toDataURL('image/jpeg', 0.9);
    a.download = 'fakenewscam.jpg';
    a.click();
  };
  img.src = lastCapturedDataUrl;
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

captureBtn.addEventListener('click', generate);
switchBtn.addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startCamera();
});
revealBtn.addEventListener('click', () => {
  revealPanel.hidden = false;
  revealBtn.disabled = true;
  requestAnimationFrame(() => {
    revealPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});
newBtn.addEventListener('click', () => {
  showView('camera');
  startCamera();
});
downloadBtn.addEventListener('click', downloadComposite);

startCamera();
