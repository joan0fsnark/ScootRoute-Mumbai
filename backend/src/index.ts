import express from 'express';
import cors from 'cors';
import { resolve } from 'node:path';
import routeRouter from './routes/route.js';
import addressSearch from './routes/address-search.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use('/api/routes', routeRouter);
app.use('/api/address-search', addressSearch);

app.get('/health', (_, res) => {
  res.json({ status: 'ok', service: 'scootroute-backend' });
});

const webRoot = process.env.SCOOTROUTE_WEB_ROOT;
if (webRoot) {
  app.use(express.static(resolve(webRoot), { extensions: ['html'] }));
}

app.listen(PORT, (error) => {
  if (error) throw error;
  console.log(`ScootRoute backend running on http://localhost:${PORT}`);
});
