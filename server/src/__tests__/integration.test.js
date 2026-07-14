'use strict';

const request = require('supertest');
const { io: socketIoClient } = require('socket.io-client');
const { createApp } = require('../app');
const { _resetStore, createRoom, addParticipant } = require('../roomStore');

let app, httpServer, io, serverUrl;

beforeAll((done) => {
  ({ app, httpServer, io } = createApp());
  httpServer.listen(0, () => {
    serverUrl = `http://localhost:${httpServer.address().port}`;
    done();
  });
});

afterAll((done) => {
  io.close(done);
});

beforeEach(() => {
  _resetStore();
});

/** 소켓 클라이언트를 생성하고 연결될 때까지 기다린다. */
function connect() {
  const socket = socketIoClient(serverUrl, { reconnection: false });
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

/** 소켓에서 지정한 이벤트가 한 번 발생할 때까지 기다린다. */
function waitFor(socket, event) {
  return new Promise((resolve) => socket.once(event, resolve));
}

describe('POST /api/rooms', () => {
  test('방 생성 시 6자리 영숫자 코드가 응답에 포함된다', async () => {
    const res = await request(app).post('/api/rooms');
    expect(res.status).toBe(200);
    expect(res.body.code).toMatch(/^[A-Z0-9]{6}$/);
  });
});

describe('GET /api/rooms/:code/timeline', () => {
  test('꼬치 2개를 다른 시각에 배치한 방의 timeline이 placedAt 오름차순으로 정렬되어 응답한다', async () => {
    const code = createRoom();
    const socketA = await connect();

    try {
      const aReady = waitFor(socketA, 'room-state');
      socketA.emit('join-room', { roomCode: code, participantId: 'participant-A', nickname: 'A', color: '#f00' });
      await aReady;

      const placed1 = waitFor(socketA, 'photo-placed');
      socketA.emit('place-photo', {
        roomCode: code,
        participantId: 'participant-A',
        photoId: 'photo-1',
        imageData: 'data:image/png;base64,abc',
        x: 100,
        y: 100,
        rotation: 0,
      });
      await placed1;

      // 타임스탬프 차이를 보장하기 위해 잠시 대기
      await new Promise((r) => setTimeout(r, 20));

      const placed2 = waitFor(socketA, 'photo-placed');
      socketA.emit('place-photo', {
        roomCode: code,
        participantId: 'participant-A',
        photoId: 'photo-2',
        imageData: 'data:image/png;base64,def',
        x: 200,
        y: 200,
        rotation: 0,
      });
      await placed2;

      const res = await request(app).get(`/api/rooms/${code}/timeline`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0].photoId).toBe('photo-1');
      expect(res.body[1].photoId).toBe('photo-2');
      expect(res.body[0].placedAt).toBeLessThanOrEqual(res.body[1].placedAt);
    } finally {
      socketA.disconnect();
    }
  });

  test('존재하지 않는 방 코드로 timeline 조회 시 404를 응답한다', async () => {
    const res = await request(app).get('/api/rooms/NOROOM/timeline');
    expect(res.status).toBe(404);
  });
});

describe('Socket.IO 통합', () => {
  test('소켓 A가 join-room 성공 시 room-state를 받는다', async () => {
    const code = createRoom();
    const socketA = await connect();

    try {
      const statePromise = waitFor(socketA, 'room-state');
      socketA.emit('join-room', { roomCode: code, participantId: 'participant-A', nickname: 'A', color: '#f00' });
      const state = await statePromise;

      expect(state).toHaveProperty('participants');
      expect(state).toHaveProperty('placedPhotos');
      expect(state.participants).toHaveProperty('participant-A');
    } finally {
      socketA.disconnect();
    }
  });

  test('소켓 A가 place-photo emit 시 같은 방의 소켓 B가 photo-placed를 수신한다', async () => {
    const code = createRoom();
    const [socketA, socketB] = await Promise.all([connect(), connect()]);

    try {
      // A 입장
      const aReady = waitFor(socketA, 'room-state');
      socketA.emit('join-room', { roomCode: code, participantId: 'participant-A', nickname: 'A', color: '#f00' });
      await aReady;

      // B 입장 (서버가 B를 room에 추가할 때까지 대기)
      const bReady = waitFor(socketB, 'room-state');
      socketB.emit('join-room', { roomCode: code, participantId: 'participant-B', nickname: 'B', color: '#00f' });
      await bReady;

      // A가 꼬치 배치 → B가 photo-placed 수신 확인
      const photoPlacedPromise = waitFor(socketB, 'photo-placed');
      socketA.emit('place-photo', {
        roomCode: code,
        participantId: 'participant-A',
        photoId: 'photo-1',
        imageData: 'data:image/png;base64,abc',
        x: 100,
        y: 200,
        rotation: 0,
      });
      const data = await photoPlacedPromise;

      expect(data.photoId).toBe('photo-1');
      expect(data.x).toBe(100);
      expect(data.y).toBe(200);
    } finally {
      socketA.disconnect();
      socketB.disconnect();
    }
  });

  test('11번째 참가자가 join-room 시 join-rejected { reason: room-full }을 받는다', async () => {
    const code = createRoom();
    // roomStore에 직접 10명 추가 (실제 소켓 10개 불필요)
    for (let i = 0; i < 10; i++) {
      addParticipant(code, `mock-${i}`, `user${i}`, '#000');
    }

    const socket11 = await connect();

    try {
      const rejectedPromise = waitFor(socket11, 'join-rejected');
      socket11.emit('join-room', { roomCode: code, participantId: 'participant-11', nickname: '11th', color: '#000' });
      const { reason } = await rejectedPromise;

      expect(reason).toBe('room-full');
    } finally {
      socket11.disconnect();
    }
  });
});
