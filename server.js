const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(__dirname));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

const rooms = new Map();
function makeCode() {
  return 'RIV-' + Math.floor(1000 + Math.random() * 9000);
}

io.on('connection', (socket) => {
  socket.on('create_room', ({ name, map, mode } = {}) => {
    const code = makeCode();
    rooms.set(code, { owner: socket.id, map: map || 'rooftop', mode: mode || 'tdm', players: {} });
    socket.join(code);
    rooms.get(code).players[socket.id] = { name: name || 'Host', hp: 100, kills: 0, deaths: 0, x: 0, y: 0, z: 26, yaw: 0 };
    socket.emit('room_joined', { code, state: rooms.get(code) });
  });

  socket.on('join_room', ({ code, name } = {}) => {
    const key = (code || '').toUpperCase();
    const room = rooms.get(key);
    if (!room) return socket.emit('room_error', { message: 'Room not found' });
    socket.join(key);
    room.players[socket.id] = { name: name || 'Striker', hp: 100, kills: 0, deaths: 0, x: 0, y: 0, z: 26, yaw: 0 };
    io.to(key).emit('room_state', room);
  });

  socket.on('state_update', ({ code, state }) => {
    const room = rooms.get((code || '').toUpperCase());
    if (!room || !room.players[socket.id]) return;
    Object.assign(room.players[socket.id], state);
    socket.to(code).emit('player_moved', { id: socket.id, state: room.players[socket.id] });
  });

  socket.on('disconnect', () => {
    for (const [code, room] of rooms.entries()) {
      if (room.players[socket.id]) {
        delete room.players[socket.id];
        io.to(code).emit('player_left', { id: socket.id });
        if (Object.keys(room.players).length === 0) rooms.delete(code);
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('RIVALS ARENA 3D server on :' + PORT));
