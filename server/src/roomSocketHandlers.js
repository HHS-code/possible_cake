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

  socket.on('join-room', ({ roomCode, nickname, color }) => {
    const result = addParticipant(roomCode, socket.id, nickname, color);

    if (!result.ok) {
      socket.emit('join-rejected', { reason: result.reason });
      return;
    }

    currentRoomCode = roomCode;
    socket.join(roomCode);

    const room = getRoom(roomCode);
    socket.emit('room-state', serializeRoomState(room));

    socket.to(roomCode).emit('participant-joined', {
      participantId: socket.id,
      nickname,
      color,
    });
  });

  socket.on('place-photo', ({ roomCode, photoId, imageData, x, y, rotation }) => {
    placePhoto(roomCode, photoId, socket.id, imageData, x, y, rotation);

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

  socket.on('move-photo', ({ roomCode, photoId, x, y }) => {
    movePhoto(roomCode, photoId, socket.id, x, y);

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

  socket.on('delete-photo', ({ roomCode, photoId }) => {
    const room = getRoom(roomCode);
    if (!room) {
      return;
    }
    const existed = room.placedPhotos.has(photoId);
    deletePhoto(roomCode, photoId, socket.id);
    const deleted = existed && !room.placedPhotos.has(photoId);

    if (deleted) {
      io.to(roomCode).emit('photo-deleted', { photoId });
    }
  });

  socket.on('disconnect', () => {
    if (!currentRoomCode) {
      return;
    }
    removeParticipant(currentRoomCode, socket.id);
    socket.to(currentRoomCode).emit('participant-left', { participantId: socket.id });
  });
}

module.exports = registerSocketHandlers;
