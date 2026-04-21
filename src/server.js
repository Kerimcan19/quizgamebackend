import app from "./app.js";
import http from "http";
import { Server } from "socket.io";
import { initSocket } from "./sockets/matchmaking.socket.js";
import { initGameSocket } from "./sockets/game.socket.js";
import prisma from "./config/db.js";

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
  },
  maxHttpBufferSize: 1e6,
  transports: ["websocket", "polling"],
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true,
  },
});

// App'a socket.io instance'ını pass et
app.locals.io = io;

initGameSocket(io);
initSocket(io);
console.log("Game socket initialized");
console.log("Matchmaking socket initialized");

const PORT = process.env.PORT || 5000;

const httpServer = server.listen(PORT, () => {
  console.log(`Server running on ${PORT}`);
});

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑 Shutting down server...");
  io.close();
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});

process.on("SIGTERM", async () => {
  console.log("\n🛑 Shutting down server...");
  io.close();
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});
