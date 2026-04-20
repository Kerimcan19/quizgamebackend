import prisma from "../config/db.js";

const activeGames = new Set(); // Başlamış oyunları takip et

export const initGameSocket = (io) => {
  io.on("connection", (socket) => {
    console.log("player connected:", socket.id);

    ///////////////////////////
    // OYUNA KATIL
    ///////////////////////////
    socket.on("joinGameRoom", async ({ gameId }) => {
      socket.join(gameId);
      console.log("joined room:", gameId);

      // Oyun zaten başlamışsa, yeni oyuncu sadece odaya katılsın
      if (activeGames.has(gameId)) {
        console.log("Game already started for:", gameId);
        return;
      }

      // Oyunu başlatılmış olarak işaretle
      activeGames.add(gameId);

      const QUESTION_COUNT = 5;

      // Zaten oluşturulmuş mu kontrol et
      let questions = await prisma.gameQuestion.findMany({
        where: { gameId },
        orderBy: { order: "asc" },
        include: { question: true },
      });

      // Eğer yoksa oluştur
      if (questions.length === 0) {
        const allQuestions = await prisma.question.findMany();

        if (allQuestions.length === 0) {
          console.log("No questions in database");
          activeGames.delete(gameId);
          return;
        }

        // Soruları rastgele karıştır
        const shuffled = allQuestions.sort(() => Math.random() - 0.5);
        const questionsToUse = shuffled.slice(0, Math.min(QUESTION_COUNT, shuffled.length));
        console.log(`Found ${allQuestions.length} questions, using ${questionsToUse.length}`);

        // GameQuestion oluştur
        await Promise.all(
          questionsToUse.map((q, index) =>
            prisma.gameQuestion.create({
              data: {
                gameId,
                questionId: q.id,
                order: index,
              },
            })
          )
        );

        // Yeni oluşturulan soruları getir
        questions = await prisma.gameQuestion.findMany({
          where: { gameId },
          orderBy: { order: "asc" },
          include: { question: true },
        });
      }

      if (questions.length === 0) {
        console.log("No questions found for game:", gameId);
        activeGames.delete(gameId);
        return;
      }

      console.log("🔥 GAME WILL START:", gameId);

      // 10 saniye geri sayış
      let countdown = 10;
      const countdownInterval = setInterval(() => {
        io.to(gameId).emit("gameCountdown", countdown);
        countdown--;
        if (countdown < 0) {
          clearInterval(countdownInterval);
        }
      }, 1000);

      // 10 saniye sonra oyunu başlat
      setTimeout(() => {
        console.log("🔥 GAME STARTED:", gameId);
        let index = 0;
        const QUESTION_DURATION = 15000; // 15 saniye

        const sendQuestion = async () => {
          if (index >= questions.length) {
            // Oyun bittiğinde sıralamayı al ve credits ver
            const standings = await prisma.gamePlayer.findMany({
              where: { gameId },
              include: { user: true },
              orderBy: { score: "desc" },
            });

            // Top 3'e credits ver
            const creditsReward = [30, 20, 10]; // 1st: 3, 2nd: 20, 3rd: 10

            for (let i = 0; i < Math.min(standings.length, 3); i++) {
              const player = standings[i];
              await prisma.user.update({
                where: { id: player.userId },
                data: {
                  credits: {
                    increment: creditsReward[i],
                  },
                },
              });
            }

            io.to(gameId).emit("gameFinished", { standings });
            activeGames.delete(gameId);
            return;
          }

          const q = questions[index].question;
          const startTime = Date.now();
          const endTime = startTime + QUESTION_DURATION;

          // Options string ise parse et
          let options = q.options;
          if (typeof options === "string") {
            try {
              options = JSON.parse(options);
            } catch (e) {
              console.error("Failed to parse options:", options);
              options = [];
            }
          }

          io.to(gameId).emit("newQuestion", {
            id: q.id,
            question: q.question,
            options: options,
            index,
            startTime,
            endTime,
            duration: QUESTION_DURATION,
          });

          // 15 saniye timer
          setTimeout(() => {
            index++;
            sendQuestion();
          }, QUESTION_DURATION);
        };

        sendQuestion();
      }, 10000); // 10 saniye delay sonra oyun başlasın
    });


    ///////////////////////////
    // ANSWER
    ///////////////////////////
    socket.on("submitAnswer", async ({ gameId, userId, questionId, answer, time }) => {
      // Aynı soruya çoklu cevap verilmesini engelle
      const existingAnswer = await prisma.answer.findFirst({
        where: {
          userId,
          questionId,
          gameId,
        },
      });

      if (existingAnswer) {
        console.log("User already answered this question");
        return;
      }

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