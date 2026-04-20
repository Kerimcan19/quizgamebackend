import prisma from "../config/db.js";

let waitingUser = null;

export const initSocket = (io) => {
  io.on("connection", (socket) => {
    console.log("connected:", socket.id);

    ////////////////////
    // QUEUE JOIN
    ////////////////////
    socket.on("joinQueue", async ({ userId }) => {
      console.log("queue join:", userId);

      // Aynı oyuncunun 2 kere queue'ya katılmasını engelle
      if (waitingUser && waitingUser.userId === userId) {
        console.log("User already in queue:", userId);
        return;
      }

      if (!waitingUser) {
        waitingUser = { socket, userId };
        return;
      }

      // eşleşme
      const player1 = waitingUser;
      const player2 = { socket, userId };

      waitingUser = null;

      // game oluştur
      const game = await prisma.game.create({
        data: {
          status: "WAITING",
        },
      });

      // oyuncuları ekle
      await prisma.gamePlayer.createMany({
        data: [
          { userId: player1.userId, gameId: game.id },
          { userId: player2.userId, gameId: game.id },
        ],
      });

      // room oluştur
      const roomId = game.id;

      player1.socket.emit("startGame", { gameId: roomId });
      player2.socket.emit("startGame", { gameId: roomId });

      await prisma.game.update({
  where: { id: game.id },
  data: { status: "ACTIVE" },
});
    });

    ////////////////////
    // DISCONNECT
    ////////////////////
    socket.on("disconnect", () => {
      console.log("disconnected:", socket.id);

      if (waitingUser?.socket.id === socket.id) {
        waitingUser = null;
      }
    });
  });
};