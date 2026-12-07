require('dotenv').config();

const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./swagger');
const chatRoutes = require('./routes/chat');

const app = express();

// There is no login, so only this machine and the local frontend are allowed by default.
const HOST = process.env.HOST || '127.0.0.1';
const PORT = process.env.PORT || 4000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';

app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json({ limit: '1mb' }));

// Swagger docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use('/api/chat', chatRoutes);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.listen(PORT, HOST, (err) => {
  if (err) {
    console.error('[startup]', err.message);
    process.exit(1);
  }
  console.log(`Chat server running on http://localhost:${PORT}`);
});
