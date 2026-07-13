'use strict';

const express = require('express');
const { createRoom } = require('./roomStore');

const router = express.Router();

router.post('/rooms', (_req, res) => {
  const code = createRoom();
  res.json({ code });
});

module.exports = router;
