'use strict';

const {
  addParticipant,
  removeParticipant,
  placePhoto,
  movePhoto,
  deletePhoto,
  getRoom,
} = require('./roomStore');

function serializeRoomState(room) {
  const participants = {};
  for (const [id, p] of room.participants.entries()) {
    participants[id] = p;
  }
  const placedPhotos = {};
  for (const [id, photo] of room.placedPhotos.entries()) {
    placedPhotos[id] = photo;
  }
  return { participants, placedPhotos };
}

/**
 * 소켓 하나에 대해 모든 이벤트 핸들러를 등록한다.
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
function registerSocketHandlers(io, socket) {
  /** @type {string | null} */
  let currentRoomCode = null;
  /** @type {string | null} */
  let currentParticipantId = null;

  socket.on('join-room', ({ roomCode, participantId, nickname, color }) => {
    const result = addParticipant(roomCode, participantId, nickname, color);

    if (!result.ok) {
      socket.emit('join-rejected', { reason: result.reason });
      return;
    }

    currentRoomCode = roomCode;
    currentParticipantId = participantId;
    socket.join(roomCode);

    const room = getRoom(roomCode);
    socket.emit('room-state', serializeRoomState(room));

    socket.to(roomCode).emit('participant-joined', {
      participantId,
      nickname,
      color,
    });
  });

  socket.on('place-photo', ({ roomCode, participantId, photoId, imageData, x, y, rotation }) => {
    placePhoto(roomCode, photoId, participantId, imageData, x, y, rotation);

    const room = getRoom(roomCode);
    if (!room) {
      return;
    }
    const photo = room.placedPhotos.get(photoId);
    if (!photo) {
      return;
    }
    io.to(roomCode).emit('photo-placed', { photoId, ...photo });
  });

  socket.on('move-photo', ({ roomCode, participantId, photoId, x, y }) => {
    movePhoto(roomCode, photoId, participantId, x, y);

    const room = getRoom(roomCode);
    if (!room) {
      return;
    }
    const photo = room.placedPhotos.get(photoId);
    if (!photo) {
      return;
    }
    io.to(roomCode).emit('photo-moved', { photoId, x: photo.x, y: photo.y });
  });

  socket.on('delete-photo', ({ roomCode, participantId, photoId }) => {
    const room = getRoom(roomCode);
    if (!room) {
      return;
    }
    const existed = room.placedPhotos.has(photoId);
    deletePhoto(roomCode, photoId, participantId);
    const deleted = existed && !room.placedPhotos.has(photoId);

    if (deleted) {
      io.to(roomCode).emit('photo-deleted', { photoId });
    }
  });

  socket.on('disconnect', () => {
    if (!currentRoomCode || !currentParticipantId) {
      return;
    }
    removeParticipant(currentRoomCode, currentParticipantId);
    socket.to(currentRoomCode).emit('participant-left', { participantId: currentParticipantId });
  });
}

module.exports = registerSocketHandlers;
