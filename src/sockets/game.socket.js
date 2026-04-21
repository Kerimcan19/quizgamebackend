import prisma from "../config/db.js";

const activeGames = new Set(); // Başlamış oyunları takip et
const settingUpGames = new Set(); // Setup işleminde olan oyunları takip et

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
        console.log("✓ Game already started for:", gameId);
        return;
      }

      // Setup işleminde mi kontrol et (race condition'u önle)
      if (settingUpGames.has(gameId)) {
        console.log("⏳ Game setup already in progress for:", gameId);
        return;
      }

      // Oyunda kaç oyuncu var kontrol et
      const playerCount = await prisma.gamePlayer.count({
        where: { gameId },
      });

      console.log(`Game ${gameId}: ${playerCount} player(s)`);

      // 2 oyuncu yoksa countdown başlatma ama room'da kalsın
      if (playerCount < 2) {
        console.log("Waiting for more players...");
        // Henüz oyun başlamadı, listener'ları aktif tutmak gerek ama başlamıyor
        io.to(gameId).emit("gameStatus", { status: "WAITING", playersCount: playerCount });
        return;
      }

      console.log("🔥 BOTH PLAYERS JOINED! STARTING COUNTDOWN!");

      // Setup'ı başlatmış olarak işaretle
      settingUpGames.add(gameId);

      // Oyunu başlatılmış olarak işaretle
      activeGames.add(gameId);

      const QUESTION_COUNT = 5;

      // Zaten oluşturulmuş mu kontrol et
      let questions = await prisma.gameQuestion.findMany({
        where: { gameId },
        orderBy: { order: "asc" },
        include: { question: true },
      });

      console.log(`🔍 Game ${gameId} already has ${questions.length} GameQuestions`);

      // Eğer yoksa oluştur
      if (questions.length === 0) {
        const allQuestions = await prisma.question.findMany();

        if (allQuestions.length === 0) {
          console.log("❌ No questions in database");
          activeGames.delete(gameId);
          return;
        }

        console.log(`📚 Total questions in DB: ${allQuestions.length}`);

        // Yeterli soru var mı kontrol et
        if (allQuestions.length < QUESTION_COUNT) {
          console.log(`⚠️ Only ${allQuestions.length} questions available, need ${QUESTION_COUNT}`);
        }

        // Fisher-Yates shuffle - soruları rastgele karıştır
        const shuffled = [...allQuestions];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }

        // Sadece QUESTION_COUNT kadar seç
        const questionsToUse = shuffled.slice(0, Math.min(QUESTION_COUNT, shuffled.length));
        console.log(`🎯 Selected ${questionsToUse.length} questions for game`);
        console.log(`📝 Question IDs: ${questionsToUse.map((q) => q.id).join(", ")}`);

        // Duplicate ID kontrolü
        const selectedIds = new Set(questionsToUse.map(q => q.id));
        if (selectedIds.size !== questionsToUse.length) {
          console.error("❌ ERROR: Duplicate questions selected!", questionsToUse.map(q => q.id));
          activeGames.delete(gameId);
          return;
        }

        // Oluşturmadan ÖNCE database'de kontrol et (race condition önleme)
        const doubleCheckQuestions = await prisma.gameQuestion.count({
          where: { gameId },
        });

        if (doubleCheckQuestions > 0) {
          console.log(`✓ Questions already created by another socket, loading them`);
          questions = await prisma.gameQuestion.findMany({
            where: { gameId },
            orderBy: { order: "asc" },
            take: QUESTION_COUNT,
            include: { question: true },
          });
        } else {
          // GameQuestion oluştur - sequential (concurrent yerine)
          console.log(`⏳ Creating ${questionsToUse.length} GameQuestion records...`);
          for (let i = 0; i < questionsToUse.length; i++) {
            const q = questionsToUse[i];
            await prisma.gameQuestion.create({
              data: {
                gameId,
                questionId: q.id,
                order: i,
              },
            });
          }
          console.log(`✅ GameQuestion records created`);

          // Yeni oluşturulan soruları getir (sadece QUESTION_COUNT kadar)
          questions = await prisma.gameQuestion.findMany({
            where: { gameId },
            orderBy: { order: "asc" },
            take: QUESTION_COUNT,
            include: { question: true },
          });
        }
        console.log(`✅ Game ${gameId} loaded with ${questions.length} questions`);
      }

      if (questions.length === 0) {
        console.log("No questions found for game:", gameId);
        activeGames.delete(gameId);
        return;
      }

      console.log("🔥 GAME WILL START:", gameId);

      // 5 saniye geri sayış
      let countdown = 5;
      const countdownInterval = setInterval(() => {
        io.to(gameId).emit("gameCountdown", countdown);
        countdown--;
        if (countdown < 0) {
          clearInterval(countdownInterval);
        }
      }, 1000);

      // 5 saniye sonra oyunu başlat
      setTimeout(() => {
        console.log("🔥 GAME STARTED:", gameId);
        let index = 0;
        const QUESTION_DURATION = 5000; // 5 saniye

        const sendQuestion = async () => {
          console.log(`📋 sendQuestion called: index=${index}, questions.length=${questions.length}`);
          if (index >= questions.length) {
            console.log(`🏁 GAME FINISHED: All ${questions.length} questions done!`);

            // Check if credits already awarded for this game
            const game = await prisma.game.findUnique({
              where: { id: gameId },
            });

            if (game && game.creditsAwarded) {
              console.log(`⚠️ Credits already awarded for game ${gameId}, skipping...`);
              io.to(gameId).emit("gameFinished", { standings: [] });
              activeGames.delete(gameId);
              settingUpGames.delete(gameId);
              return;
            }

            // Oyun bittiğinde sıralamayı al ve credits ver
            const standings = await prisma.gamePlayer.findMany({
              where: { gameId },
              include: { user: true },
              orderBy: { score: "desc" },
            });

            // Top 3'e credits ver
            const creditsReward = [30, 20, 10];

            for (let i = 0; i < Math.min(standings.length, 3); i++) {
              const player = standings[i];
              const creditAmount = creditsReward[i];

              await prisma.user.update({
                where: { id: player.userId },
                data: {
                  credits: {
                    increment: creditAmount,
                  },
                },
              });
            }

            // Mark game as credits awarded
            await prisma.game.update({
              where: { id: gameId },
              data: { creditsAwarded: true },
            });

            io.to(gameId).emit("gameFinished", { standings });
            activeGames.delete(gameId);
            settingUpGames.delete(gameId);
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

          // 10 saniye timer
          const questionTimer = setTimeout(async () => {
            console.log(`⏱️ TIMER EXPIRED for question ${index} in game ${gameId}`);
            try {
              // Sorunun sonunda doğru cevabı ve tüm oyuncu cevaplarını gönder
              const answers = await prisma.answer.findMany({
                where: { questionId: q.id, gameId },
              });

              // Tüm kullanıcıları getir
              const userIds = [...new Set(answers.map((a) => a.userId))];
              const users = await prisma.user.findMany({
                where: { id: { in: userIds } },
              });
              const userMap = Object.fromEntries(users.map((u) => [u.id, u.username]));

              const standings = await prisma.gamePlayer.findMany({
                where: { gameId },
                include: { user: true },
                orderBy: { score: "desc" },
              });

              console.log(`📊 Question ${index} finished, sending results for game ${gameId}`);
              io.to(gameId).emit("questionResult", {
                correctAnswer: q.answer,
                playerAnswers: answers.map((a) => ({
                  userId: a.userId,
                  username: userMap[a.userId] || "Unknown",
                  answer: a.answer,
                  isCorrect: a.isCorrect,
                })),
                standings,
              });

              console.log(`⏳ Waiting 3 seconds before next question for game ${gameId}`);
              // 3 saniye sonra sıradaki soruya geç
              setTimeout(() => {
                index++;
                console.log(`➡️ NOW calling sendQuestion with index=${index}, questions.length=${questions.length}`);
                sendQuestion();
              }, 3000);
            } catch (err) {
              console.error("ERROR in question timer for question", index, ":", err.message);
              index++;
              console.log(`❌ ERROR: Incrementing to index=${index}, calling sendQuestion`);
              sendQuestion();
            }
          }, QUESTION_DURATION);
        };

        sendQuestion();
      }, 5000); // 5 saniye delay sonra oyun başlasın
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

      // Puan hesapla (sadece doğru cevaplar için)
      let earnedPoints = 0;
      if (isCorrect) {
        // Zaman-tabanlı puanlama: 100 (hızlı) - 70 (yavaş) arasında
        const QUESTION_DURATION = 5000; // 5 saniye
        const maxPoints = 100;
        const minPoints = 70;
        const timeRange = maxPoints - minPoints;
        earnedPoints = Math.max(minPoints, Math.round(maxPoints - ((time / QUESTION_DURATION) * timeRange)));

        // Toplam puanı güncelle
        const currentPlayer = await prisma.gamePlayer.findFirst({
          where: { userId, gameId },
        });

        const newScore = (currentPlayer?.score || 0) + earnedPoints;

        await prisma.gamePlayer.updateMany({
          where: { userId, gameId },
          data: {
            score: newScore,
          },
        });
      }

      // anlık feedback
      io.to(gameId).emit("answerResult", {
        userId,
        isCorrect,
        points: earnedPoints,
      });
    });

    ///////////////////////////
    // DISCONNECT
    ///////////////////////////
    socket.on("disconnect", async () => {
      console.log("disconnected:", socket.id);
      // Temizlemeyi yap - herhangi bir game setup'ında bu socket varsa sil
      for (const gameId of settingUpGames) {
        const room = io.sockets.adapter.rooms.get(gameId);
        if (room && room.size === 0) {
          settingUpGames.delete(gameId);
          activeGames.delete(gameId);
          console.log(`🧹 Cleaned up game ${gameId} - no players left`);
        }
      }
    });
  });
};