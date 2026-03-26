require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/status', require('./routes/status'));
app.use('/api/insert-gl', require('./routes/insertGL'));
app.use('/api/dr', require('./routes/dr'));
app.use('/api/stream-config', require('./routes/streamConfig'));
app.use('/api/reset-connectors', require('./routes/resetConnectors'));
app.use('/api/services', require('./routes/services'));
app.use('/api/data-scripts', require('./routes/dataScripts'));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Dashboard backend running on port ${PORT}`));
