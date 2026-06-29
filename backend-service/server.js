const express = require('express');
const app = express();
const PORT = 5000; // The backend runs internally on port 5000

app.get('/api/data', (req, res) => {
    res.json({
        status: "success",
        message: "Hello from the secure backend server! If you see this, you bypassed or passed the rate limiter."
    });
});

app.listen(PORT, () => {
    console.log(`Backend service running internally on port ${PORT}`);
});