const { PeerServer } = require('peer');

const peerServer = PeerServer({
  port: 9001,
  host: '0.0.0.0',
  path: '/myapp',
  allow_discovery: true
});

console.log('PeerJS server running on 0.0.0.0:9001 (accessible from network)');

peerServer.on('connection', (client) => {
  console.log('Client connected:', client.getId());
});

peerServer.on('disconnect', (client) => {
  console.log('Client disconnected:', client.getId());
});
