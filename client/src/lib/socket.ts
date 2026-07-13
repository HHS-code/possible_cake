import { io } from 'socket.io-client'
import type { Socket } from 'socket.io-client'

let socket: Socket | null = null

export function getSocket(): Socket {
  if (!socket) {
    socket = io()
  }
  return socket
}

export function resetSocket(): void {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}
