const {
  createRoom,
  getRoom,
  addParticipant,
  removeParticipant,
  placePhoto,
  movePhoto,
  deletePhoto,
  setEmptyRoomTimeoutMs,
  _resetStore,
} = require('../roomStore');

beforeEach(() => {
  _resetStore();
  setEmptyRoomTimeoutMs(24 * 60 * 60 * 1000);
});

describe('createRoom / getRoom', () => {
  test('방 생성 후 getRoom으로 조회하면 RoomState를 반환한다', () => {
    const code = createRoom();

    expect(typeof code).toBe('string');
    expect(code).toHaveLength(6);

    const room = getRoom(code);
    expect(room).not.toBeNull();
    expect(room.code).toBe(code);
    expect(room.participants.size).toBe(0);
    expect(room.placedPhotos.size).toBe(0);
    expect(room.emptyTimer).toBeNull();
  });

  test('존재하지 않는 코드로 getRoom 시 null을 반환한다', () => {
    expect(getRoom('XXXXXX')).toBeNull();
  });

  test('생성된 방 코드는 6자리 영숫자이다', () => {
    const code = createRoom();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
  });
});

describe('addParticipant', () => {
  test('참가자를 추가하면 ok: true를 반환하고 participants에 등록된다', () => {
    const code = createRoom();

    const result = addParticipant(code, 'socket-1', '홍길동', '#ff0000');

    expect(result).toEqual({ ok: true });
    const room = getRoom(code);
    expect(room.participants.size).toBe(1);
    expect(room.participants.get('socket-1')).toEqual({ nickname: '홍길동', color: '#ff0000' });
  });

  test('참가자 10명까지 추가하면 모두 ok: true이다', () => {
    const code = createRoom();

    for (let i = 1; i <= 10; i++) {
      const result = addParticipant(code, `socket-${i}`, `user${i}`, '#000000');
      expect(result).toEqual({ ok: true });
    }

    expect(getRoom(code).participants.size).toBe(10);
  });

  test('11번째 참가자 추가는 ok: false, reason: room-full을 반환한다', () => {
    const code = createRoom();

    for (let i = 1; i <= 10; i++) {
      addParticipant(code, `socket-${i}`, `user${i}`, '#000000');
    }

    const result = addParticipant(code, 'socket-11', 'overflow', '#000000');
    expect(result).toEqual({ ok: false, reason: 'room-full' });
    expect(getRoom(code).participants.size).toBe(10);
  });

  test('존재하지 않는 방에 참가자 추가 시 ok: false, reason: room-not-found를 반환한다', () => {
    const result = addParticipant('NOROOM', 'socket-1', '홍길동', '#ff0000');
    expect(result).toEqual({ ok: false, reason: 'room-not-found' });
  });

  test('참가자 추가 시 진행 중인 삭제 타이머가 취소된다', (done) => {
    setEmptyRoomTimeoutMs(50);
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    removeParticipant(code, 'socket-1');

    // 타이머가 시작됐지만 재입장으로 취소해야 함
    addParticipant(code, 'socket-2', 'user2', '#000');

    setTimeout(() => {
      // 50ms 이후에도 방이 살아있어야 함
      expect(getRoom(code)).not.toBeNull();
      done();
    }, 100);
  });
});

describe('removeParticipant', () => {
  test('참가자를 제거하면 participants에서 사라진다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    removeParticipant(code, 'socket-1');
    expect(getRoom(code).participants.size).toBe(0);
  });

  test('마지막 참가자 제거 시 삭제 타이머가 시작된다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    removeParticipant(code, 'socket-1');
    expect(getRoom(code).emptyTimer).not.toBeNull();
  });

  test('마지막 참가자 제거 후 타이머 만료 시 getRoom이 null을 반환한다', (done) => {
    setEmptyRoomTimeoutMs(50);
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    removeParticipant(code, 'socket-1');

    setTimeout(() => {
      expect(getRoom(code)).toBeNull();
      done();
    }, 100);
  });

  test('참가자가 아직 남아있으면 타이머가 시작되지 않는다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    addParticipant(code, 'socket-2', 'user2', '#000');
    removeParticipant(code, 'socket-1');
    expect(getRoom(code).emptyTimer).toBeNull();
  });
});

describe('placePhoto', () => {
  test('꼬치를 배치하면 placedPhotos에 등록되고 placedAt이 기록된다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');

    const before = Date.now();
    placePhoto(code, 'photo-1', 'socket-1', 'data:image/png;base64,...', 100, 200, 45);
    const after = Date.now();

    const room = getRoom(code);
    const photo = room.placedPhotos.get('photo-1');
    expect(photo).toBeDefined();
    expect(photo.ownerId).toBe('socket-1');
    expect(photo.imageData).toBe('data:image/png;base64,...');
    expect(photo.x).toBe(100);
    expect(photo.y).toBe(200);
    expect(photo.rotation).toBe(45);
    expect(photo.placedAt).toBeGreaterThanOrEqual(before);
    expect(photo.placedAt).toBeLessThanOrEqual(after);
  });
});

describe('movePhoto', () => {
  test('소유자가 꼬치를 이동하면 좌표가 갱신된다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    placePhoto(code, 'photo-1', 'socket-1', 'data:...', 100, 200, 0);

    movePhoto(code, 'photo-1', 'socket-1', 300, 400);

    const photo = getRoom(code).placedPhotos.get('photo-1');
    expect(photo.x).toBe(300);
    expect(photo.y).toBe(400);
  });

  test('다른 사람이 movePhoto를 시도해도 좌표가 변하지 않는다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    addParticipant(code, 'socket-2', 'user2', '#000');
    placePhoto(code, 'photo-1', 'socket-1', 'data:...', 100, 200, 0);

    movePhoto(code, 'photo-1', 'socket-2', 999, 999);

    const photo = getRoom(code).placedPhotos.get('photo-1');
    expect(photo.x).toBe(100);
    expect(photo.y).toBe(200);
  });
});

describe('deletePhoto', () => {
  test('소유자가 꼬치를 삭제하면 placedPhotos에서 사라진다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    placePhoto(code, 'photo-1', 'socket-1', 'data:...', 100, 200, 0);

    deletePhoto(code, 'photo-1', 'socket-1');

    expect(getRoom(code).placedPhotos.has('photo-1')).toBe(false);
  });

  test('다른 사람이 deletePhoto를 시도해도 꼬치가 사라지지 않는다', () => {
    const code = createRoom();
    addParticipant(code, 'socket-1', 'user1', '#000');
    addParticipant(code, 'socket-2', 'user2', '#000');
    placePhoto(code, 'photo-1', 'socket-1', 'data:...', 100, 200, 0);

    deletePhoto(code, 'photo-1', 'socket-2');

    expect(getRoom(code).placedPhotos.has('photo-1')).toBe(true);
  });
});
