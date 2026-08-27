import { io } from 'socket.io-client';
import { Frame, SERVER_PORT } from '@mario-office/shared';
import { useOffice } from './store';

export function connect() {
  const url = `http://${location.hostname}:${SERVER_PORT}/office`;
  const socket = io(url, { transports: ['websocket', 'polling'] });
  socket.on('connect', () => useOffice.getState().setConnected(true));
  socket.on('disconnect', () => useOffice.getState().setConnected(false));
  socket.on('frame', (f: Frame) => useOffice.getState().applyFrame(f));
}
