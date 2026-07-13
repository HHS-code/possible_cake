'use strict';

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const roomHttpRoutes = require('./roomHttpRoutes');
const registerSocketHandlers = require('./roomSocketHandlers');

function createApp() {
  const app = express();
  app.use(express.json());

  // 프로덕션 빌드 시 client/dist 정적 서빙 (폴더 없으면 그냥 통과)
  const clientDist = path.join(__dirname, '../../client/dist');
  app.use(express.static(clientDist));

  app.use('/api', roomHttpRoutes);

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' },
  });

  io.on('connection', (socket) => {
    registerSocketHandlers(io, socket);
  });

  return { app, httpServer, io };
}

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  const { httpServer } = createApp();
  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = { createApp };
