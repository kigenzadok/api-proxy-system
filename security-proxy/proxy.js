require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const Redis = require('ioredis');
const { rateLimit } = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = process.env.PORT || 3000;
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5000';

// 1. Drop-in Security Headers (Blocks clickjacking, sniff attacks)
app.use(helmet());

// 2. Establish connection to our Redis tracker
const redisClient = new Redis(process.env.REDIS_URL);
redisClient.on('connect', () => console.log(' Connected to Redis Rate-Limit Store.'));
redisClient.on('error', (err) => console.error('Redis connection issue:', err));

// 3. Define the structural Rate Limiting policy
const strictLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1-minute window tracking
    max: 5, // Strict limit: max 5 requests per minute for testing
    standardHeaders: 'draft-7', // Sends back remaining quota info in headers
    legacyHeaders: false,
    store: new RedisStore({
        sendCommand: (...args) => redisClient.call(...args),
    }),
    handler: (req, res) => {
        res.status(429).json({
            error: "Too Many Requests",
            message: "Rate limit exceeded. You can only call this API 5 times a minute."
        });
    }
});

// Apply the rate limiter across all incoming paths
app.use(strictLimiter);

// 4. Set up Reverse Proxy mapping
const proxyConfiguration = createProxyMiddleware({
    target: BACKEND_URL,
    changeOrigin: true,
    onProxyReq: (proxyReq, req, res) => {
        // Strip client-injected headers to prevent internal spoofing attacks
        proxyReq.removeAttribute('X-Internal-Secret');
        // Attach confirmation token so the backend knows this traffic passed safety checks
        proxyReq.setHeader('X-Proxy-Verified', 'true');
    },
    onError: (err, req, res) => {
        res.status(502).json({ error: 'Bad Gateway', message: 'The backend service seems offline.' });
    }
});

// Catch-all route to intercept and forward traffic
app.use('/', proxyConfiguration);

app.listen(PORT, () => {
    console.log(`🔒 Proxy shielding active on http://localhost:${PORT}`);
});