'use strict';

const express = require('express');
const { createRoom, getRoom } = require('./roomStore');

const router = express.Router();

router.post('/rooms', (_req, res) => {
  const code = createRoom();
  res.json({ code });
});

router.get('/rooms/:code/timeline', (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) {
    return res.status(404).json({ error: 'room-not-found' });
  }
  const photos = Array.from(room.placedPhotos.entries())
    .map(([photoId, photo]) => ({ photoId, ...photo }))
    .sort((a, b) => a.placedAt - b.placedAt);
  res.json(photos);
});

module.exports = router;
