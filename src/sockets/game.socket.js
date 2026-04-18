import prisma from "../config/db.js";

export const initGameSocket = (io) => {
  io.on("connection", (socket) => {
    console.log("player connected:", socket.id);

    ///////////////////////////
    // OYUNA KATIL
    ///////////////////////////
    socket.on("joinGameRoom", async ({ gameId }) => {
      socket.join(gameId);
      console.log("joined room:", gameId);
    });

    ///////////////////////////
    // NEXT QUESTION
    ///////////////////////////
    socket.on("startGame", async ({ gameId }) => {
      const questions = await prisma.gameQuestion.findMany({
        where: { gameId },
        orderBy: { order: "asc" },
        include: { question: true },
      });

      let index = 0;

      const sendQuestion = async () => {
        if (index >= questions.length) {
          io.to(gameId).emit("gameFinished");
          return;
        }

        const q = questions[index].question;

        io.to(gameId).emit("newQuestion", {
          id: q.id,
          question: q.question,
          options: q.options,
          index,
        });

        // 15 saniye timer
        setTimeout(() => {
          index++;
          sendQuestion();
        }, 15000);
      };

      sendQuestion();
    });

    ///////////////////////////
    // ANSWER
    ///////////////////////////
    socket.on("submitAnswer", async ({ gameId, userId, questionId, answer, time }) => {
      const question = await prisma.question.findUnique({
        where: { id: questionId },
      });

      if (!question) return;

      const isCorrect = question.answer === answer;

      let score = 0;

      if (isCorrect) {
        score = Math.max(100 - time, 10);
      }

      // answer kaydet
      await prisma.answer.create({
        data: {
          userId,
          questionId,
          gameId,
          isCorrect,
          time,
        },
      });

      // score update
      await prisma.gamePlayer.updateMany({
        where: { userId, gameId },
        data: {
          score: {
            increment: score,
          },
        },
      });

      // anlık feedback
      io.to(gameId).emit("answerResult", {
        userId,
        isCorrect,
        score,
      });
    });

    ///////////////////////////
    // DISCONNECT
    ///////////////////////////
    socket.on("disconnect", () => {
      console.log("disconnected:", socket.id);
    });
  });
};