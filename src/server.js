import app from "./app.js";
import http from "http";
import { Server } from "socket.io";
import { initSocket } from "./sockets/matchmaking.socket.js";
import { initGameSocket } from "./sockets/game.socket.js";


const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

// App'a socket.io instance'ını pass et
app.locals.io = io;

initGameSocket(io);
initSocket(io);
console.log("Game socket initialized");
console.log("Matchmaking socket initialized");

  


server.listen(5000, () => {
  console.log("Server running on 5000");
});