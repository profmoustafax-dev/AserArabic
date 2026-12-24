import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleCoachRequest } from './server/handlers/coachHandler';
import { handleSttRequest } from './server/handlers/sttHandler';
import { handleTtsRequest } from './server/handlers/ttsHandler';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_ORIGINS = [
  /^https?:\/\/localhost(:\d+)?$/,
  /^https?:\/\/127\.0\.0\.1(:\d+)?$/,
  /^https:\/\/[a-z0-9-]+\.github\.io$/,
  /^https:\/\/cinderella-science\.vercel\.app$/,
  /^https:\/\/.*\.ai\.studio$/,
  /^https:\/\/.*\.googleusercontent\.com$/,
  /^https:\/\/.*\.run\.app$/,
];

export const app = express();

app.set('trust proxy', 1);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.some((rx) => rx.test(origin))) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST', 'OPTIONS'],
  }),
);

app.use(express.json({ limit: '8mb' }));

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    subjectId: 'arabic-prep3',
    totalMarks: 40,
    examDurationMinutes: 150,
  });
});

app.post('/api/coach', handleCoachRequest);
app.post('/api/tts', handleTtsRequest);
app.post('/api/stt', handleSttRequest);

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  if (!process.env.VERCEL) {
    app.listen(port, '0.0.0.0', () => {
      console.log(`Project Aser Prep 3 Arabic listening on http://localhost:${port}`);
    });
  }
}

void startServer();

export default app;
