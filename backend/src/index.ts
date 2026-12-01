import express from 'express';
import cors from 'cors';
import routeRouter from './routes/route.js';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use('/api/routes', routeRouter);

app.get('/health', (_, res) => {
  res.json({ status: 'ok', service: 'scootroute-backend' });
});

app.listen(PORT, () => {
  console.log(`ScootRoute backend running on http://localhost:${PORT}`);
});