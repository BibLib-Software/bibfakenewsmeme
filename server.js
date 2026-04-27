require('dotenv').config();
const express = require('express');
const rateLimit = require('express-rate-limit');
const path = require('path');

const headlineRoutes = require('./routes/headline');

const app = express();

app.set('trust proxy', 1);

app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'For mange anmodninger. Prøv igen om lidt. / Too many requests. Try again shortly.' }
});

const generationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: 'For mange genereringer. Vent et øjeblik. / Too many generations. Wait a moment.' }
});

app.use('/api/', apiLimiter);
app.use('/api/headline', generationLimiter, headlineRoutes);

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'app.html'));
});

app.get('*', (req, res) => {
  res.redirect('/');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`FakeNewsCam kører på port ${PORT}`);
});
