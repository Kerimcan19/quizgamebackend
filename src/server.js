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

initSocket(io);

server.listen(5000, () => {
  console.log("Server running on 5000");
});