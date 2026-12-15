import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { processBuAiRequest } from './netlify/functions/bu-ai.ts';
import { authenticateCaller, AuthError } from './netlify/functions/lib/auth.ts';
import { loadApprovedFaqKnowledgeBase } from './netlify/functions/lib/faq.ts';

const PORT = 3000;
const HOST = '0.0.0.0';

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      aiConfigured: process.env.AI_ENABLED !== 'false' && Boolean(process.env.BU_AI_API_KEY),
    });
  });

  app.get('/api/faqs', async (req: Request, res: Response) => {
    try {
      const caller = await authenticateCaller(req.headers.authorization);
      const kb = loadApprovedFaqKnowledgeBase();
      const items = kb.items.filter(
        (item) => item.audience === 'both' || item.audience === caller.role
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        knowledgeBaseVersion: kb.knowledgeBaseVersion,
        aiLiveAvailable: process.env.AI_ENABLED !== 'false' && Boolean(process.env.BU_AI_API_KEY),
        items,
      });
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.code, message: err.message });
        return;
      }
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'ไม่สามารถยืนยันตัวตนได้' });
    }
  });

  const handleAiProxy = async (req: Request, res: Response) => {
    const rawBody =
      typeof req.body === 'string'
        ? req.body
        : req.body && typeof req.body === 'object'
          ? JSON.stringify(req.body)
          : '';

    const normalizedHeaders: Record<string, string | undefined> = {};
    for (const [key, val] of Object.entries(req.headers)) {
      normalizedHeaders[key] = Array.isArray(val) ? val[0] : val;
    }

    const result = await processBuAiRequest({
      method: req.method,
      headers: normalizedHeaders,
      body: rawBody,
    });

    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
    res.status(result.statusCode).send(result.body);
  };

  const textBodyMiddleware = express.text({ type: '*/*', limit: '8kb' });
  app.all('/.netlify/functions/bu-ai', textBodyMiddleware, handleAiProxy);
  app.all('/api/bu-ai', textBodyMiddleware, handleAiProxy);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      res.status(404).send('Build output not found');
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`KiddyGym server running on http://${HOST}:${PORT}`);
  });
}

void startServer();
