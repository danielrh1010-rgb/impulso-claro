import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeRoutedTask, testGeminiConnection, type RouteRequestPayload } from './geminiService.js';
import { getWorkspaceRecord, sanitizeWorkspaceId, saveWorkspaceRecord } from './syncStore.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST_DIR = resolve(__dirname, '../dist');

const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'impulso-claro-api',
    timestamp: new Date().toISOString()
  });
});

app.post('/api/gemini/test', async (req, res) => {
  const headerKey = req.header('x-gemini-api-key') ?? '';
  const result = await testGeminiConnection(headerKey);
  res.status(200).json(result);
});

app.post('/api/gemini/route', async (req, res) => {
  const headerKey = req.header('x-gemini-api-key') ?? '';
  const payload = req.body as RouteRequestPayload | undefined;

  if (!payload || !payload.taskType || !payload.routingMode || !payload.tone) {
    res.status(400).json({
      ok: false,
      errorMessage: 'Solicitud incompleta para enrutamiento Gemini.'
    });
    return;
  }

  const result = await executeRoutedTask(headerKey, payload);
  res.status(200).json(result);
});

app.get('/api/sync/:workspaceId', async (req, res) => {
  const safeId = sanitizeWorkspaceId(req.params.workspaceId);
  if (!safeId) {
    res.status(400).json({ ok: false, error: 'Código de espacio inválido (usa 3-48 letras, números, - o _).' });
    return;
  }

  const record = await getWorkspaceRecord(safeId);
  if (!record) {
    res.status(404).json({ ok: false, error: 'Aún no hay respaldo en la nube para este código.' });
    return;
  }

  res.json({ ok: true, record });
});

app.put('/api/sync/:workspaceId', async (req, res) => {
  const safeId = sanitizeWorkspaceId(req.params.workspaceId);
  if (!safeId) {
    res.status(400).json({ ok: false, error: 'Código de espacio inválido (usa 3-48 letras, números, - o _).' });
    return;
  }

  const body = req.body as { state?: Record<string, unknown> } | undefined;
  if (!body?.state || typeof body.state !== 'object') {
    res.status(400).json({ ok: false, error: 'Falta el objeto state para guardar.' });
    return;
  }

  const record = await saveWorkspaceRecord(safeId, body.state);
  res.json({ ok: true, updatedAt: record.updatedAt });
});

const shouldServeStatic =
  process.env.SERVE_STATIC === 'true' ||
  (process.env.NODE_ENV === 'production' && existsSync(resolve(DIST_DIR, 'index.html')));

if (shouldServeStatic && existsSync(resolve(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(resolve(DIST_DIR, 'index.html'));
  });
}

const port = Number(process.env.PORT) || (process.env.SERVE_STATIC === 'true' ? 5173 : 3001);
app.listen(port, '0.0.0.0', () => {
  console.log(`ImpulsoClaro server escuchando en http://127.0.0.1:${port}`);
});
