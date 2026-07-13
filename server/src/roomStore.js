'use strict';

const ROOM_CODE_LENGTH = 6;
const ROOM_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_PARTICIPANTS = 10;
const DEFAULT_EMPTY_ROOM_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24시간

/** @type {Map<string, RoomState>} */
const rooms = new Map();

let emptyRoomTimeoutMs = DEFAULT_EMPTY_ROOM_TIMEOUT_MS;

/**
 * 테스트에서 타이머 만료 시간을 짧게 override하기 위한 설정 함수.
 * @param {number} ms
 */
function setEmptyRoomTimeoutMs(ms) {
  emptyRoomTimeoutMs = ms;
}

/**
 * 테스트용 — 전체 방 목록을 초기화한다.
 */
function _resetStore() {
  for (const room of rooms.values()) {
    if (room.emptyTimer !== null) {
      clearTimeout(room.emptyTimer);
    }
  }
  rooms.clear();
  emptyRoomTimeoutMs = DEFAULT_EMPTY_ROOM_TIMEOUT_MS;
}

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

function buildEmptyRoomState(code) {
  return {
    code,
    createdAt: Date.now(),
    participants: new Map(),
    placedPhotos: new Map(),
    emptyTimer: null,
  };
}

/**
 * 방을 생성한다. 6자리 영숫자 코드를 발급하고 RoomState를 초기화해 반환한다.
 * @returns {string} 방 코드
 */
function createRoom() {
  let code = generateRoomCode();
  while (rooms.has(code)) {
    code = generateRoomCode();
  }
  rooms.set(code, buildEmptyRoomState(code));
  return code;
}

/**
 * 코드로 방 상태를 조회한다.
 * @param {string} code
 * @returns {RoomState | null}
 */
function getRoom(code) {
  return rooms.get(code) ?? null;
}

/**
 * 방에 참가자를 추가한다.
 * 방이 없거나 10명 정원 초과 시 ok: false를 반환한다(예외를 던지지 않음).
 * 성공 시 진행 중인 삭제 타이머를 취소한다.
 * @param {string} code
 * @param {string} participantId
 * @param {string} nickname
 * @param {string} color
 * @returns {{ ok: boolean, reason?: string }}
 */
function addParticipant(code, participantId, nickname, color) {
  const room = rooms.get(code);
  if (!room) {
    return { ok: false, reason: 'room-not-found' };
  }
  if (room.participants.size >= MAX_PARTICIPANTS) {
    return { ok: false, reason: 'room-full' };
  }

  if (room.emptyTimer !== null) {
    clearTimeout(room.emptyTimer);
    room.emptyTimer = null;
  }

  room.participants.set(participantId, { nickname, color });
  return { ok: true };
}

/**
 * 방에서 참가자를 제거한다.
 * 제거 후 참가자가 0명이면 삭제 타이머를 시작한다.
 * @param {string} code
 * @param {string} participantId
 */
function removeParticipant(code, participantId) {
  const room = rooms.get(code);
  if (!room) {
    return;
  }

  room.participants.delete(participantId);

  if (room.participants.size === 0) {
    room.emptyTimer = setTimeout(() => {
      rooms.delete(code);
    }, emptyRoomTimeoutMs);
  }
}

/**
 * 케이크에 꼬치를 배치한다. placedAt에 현재 시각(ms)을 기록한다.
 * @param {string} code
 * @param {string} photoId
 * @param {string} ownerId
 * @param {string} imageData base64 PNG
 * @param {number} x
 * @param {number} y
 * @param {number} rotation
 */
function placePhoto(code, photoId, ownerId, imageData, x, y, rotation) {
  const room = rooms.get(code);
  if (!room) {
    return;
  }

  room.placedPhotos.set(photoId, {
    ownerId,
    imageData,
    x,
    y,
    rotation,
    placedAt: Date.now(),
  });
}

/**
 * 배치된 꼬치의 위치를 이동한다.
 * requesterId가 실제 소유자와 다르면 아무 일도 하지 않는다.
 * @param {string} code
 * @param {string} photoId
 * @param {string} requesterId
 * @param {number} x
 * @param {number} y
 */
function movePhoto(code, photoId, requesterId, x, y) {
  const room = rooms.get(code);
  if (!room) {
    return;
  }

  const photo = room.placedPhotos.get(photoId);
  if (!photo) {
    return;
  }
  if (photo.ownerId !== requesterId) {
    return;
  }

  photo.x = x;
  photo.y = y;
}

/**
 * 배치된 꼬치를 삭제한다.
 * requesterId가 실제 소유자와 다르면 아무 일도 하지 않는다.
 * @param {string} code
 * @param {string} photoId
 * @param {string} requesterId
 */
function deletePhoto(code, photoId, requesterId) {
  const room = rooms.get(code);
  if (!room) {
    return;
  }

  const photo = room.placedPhotos.get(photoId);
  if (!photo) {
    return;
  }
  if (photo.ownerId !== requesterId) {
    return;
  }

  room.placedPhotos.delete(photoId);
}

module.exports = {
  createRoom,
  getRoom,
  addParticipant,
  removeParticipant,
  placePhoto,
  movePhoto,
  deletePhoto,
  setEmptyRoomTimeoutMs,
  _resetStore,
};
