import prisma from "../config/db.js";

const QUESTION_COUNT = 5;
////////////////////
/// CREATE GAME
////////////////////
export const createGame = async (req, res) => {
  try {
    const { type = "MATCHED", createdBy, invitedUserId } = req.body;

    const game = await prisma.game.create({
      data: {
        status: "WAITING",
        type,
        createdBy,
      },
    });

    // Oyun oluşturanı oyuncuya ekle
    if (createdBy) {
      await prisma.gamePlayer.create({
        data: {
          userId: createdBy,
          gameId: game.id,
        },
      });
    }

    // Eğer özel oyun ise ve davet varsa, socket event gönder
    if (type === "PRIVATE" && invitedUserId) {
      const io = req.app.locals.io;
      const creator = await prisma.user.findUnique({
        where: { id: createdBy },
        select: { username: true },
      });

      io.emit("gameInvite", {
        gameId: game.id,
        invitedUserId,
        creatorId: createdBy,
        creatorName: creator?.username,
      });
    }

    res.json(game);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// GET ALL
////////////////////
export const getGames = async (req, res) => {
  try {
    const games = await prisma.game.findMany({
      include: {
        players: true,
      },
    });

    res.json(games);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getPrivateGamesByFriends = async (req, res) => {
  try {
    const { userId } = req.params;

    // Kullanıcının arkadaşları
    const friendships = await prisma.friendship.findMany({
      where: {
        status: "ACCEPTED",
        OR: [
          { senderId: userId },
          { receiverId: userId },
        ],
      },
    });

    const friendIds = friendships.map((f) =>
      f.senderId === userId ? f.receiverId : f.senderId
    );

    // Arkadaşlar tarafından oluşturulan WAITING özel oyunlar
    const games = await prisma.game.findMany({
      where: {
        type: "PRIVATE",
        status: "WAITING",
        createdBy: {
          in: friendIds,
        },
      },
      include: {
        players: {
          include: {
            user: {
              select: { id: true, username: true },
            },
          },
        },
      },
    });

    res.json(games);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// GET BY ID
////////////////////
export const getGameById = async (req, res) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
      include: {
        players: {
          include: {
            user: true,
          },
        },
      },
    });

    if (!game) {
      return res.status(404).json({ message: "Game not found" });
    }

    res.json(game);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// JOIN GAME
////////////////////
export const joinGame = async (req, res) => {
  try {
    const { id } = req.params; // gameId
    const { userId } = req.body;

    const game = await prisma.game.findUnique({
      where: { id },
      include: { players: true },
    });

    if (!game) {
      return res.status(404).json({ message: "Game not found" });
    }

    if (game.players.length >= 2) {
      return res.status(400).json({ message: "Game is full" });
    }

    // PRIVATE oyunlarda arkadaş kontrolü
    if (game.type === "PRIVATE") {
      const friendship = await prisma.friendship.findFirst({
        where: {
          status: "ACCEPTED",
          OR: [
            { senderId: userId, receiverId: game.createdBy },
            { senderId: game.createdBy, receiverId: userId },
          ],
        },
      });

      if (!friendship) {
        return res.status(403).json({ message: "Not friends with the host" });
      }
    }

    const player = await prisma.gamePlayer.create({
      data: {
        userId,
        gameId: id,
      },
    });

    // 2 kişi olduysa başlat
    if (game.players.length + 1 === 2) {
      await prisma.game.update({
        where: { id },
        data: { status: "ACTIVE" },
      });
    }

    res.json(player);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// FINISH GAME
////////////////////
export const finishGame = async (req, res) => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({ where: { id } });

    if (!game) {
      return res.status(404).json({ message: "Game not found" });
    }

    const players = await prisma.gamePlayer.findMany({
      where: { gameId: id },
      include: { user: true },
    });

    // sıralama yap (en yüksek skora göre)
    const ranking = players.sort((a, b) => b.score - a.score);

    const awardedPlayers = [];

    // sadece MATCHED oyunlarda kredi ver
    if (game.type === "MATCHED") {
      const credits = [30, 20, 10]; // 1., 2., 3. sıradakiler

      for (let i = 0; i < Math.min(3, ranking.length); i++) {
        const player = ranking[i];
        const creditAmount = credits[i];

        await prisma.user.update({
          where: { id: player.userId },
          data: {
            credits: {
              increment: creditAmount,
            },
          },
        });

        awardedPlayers.push({
          rank: i + 1,
          player,
          creditsAwarded: creditAmount,
        });
      }
    }

    await prisma.game.update({
      where: { id },
      data: {
        status: "FINISHED",
      },
    });

    res.json({
      message: "Game finished",
      ranking,
      awards: awardedPlayers,
      gameType: game.type,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const startGame = async (req, res) => {
  try {
    const { id } = req.params; // gameId

    // Tüm soruları çek ve rastgele karıştır
    const allQuestions = await prisma.question.findMany();
    const shuffled = allQuestions.sort(() => Math.random() - 0.5);
    const questions = shuffled.slice(0, QUESTION_COUNT);

    if (questions.length < QUESTION_COUNT) {
      return res.status(400).json({ message: "Not enough questions" });
    }

    // gameQuestion oluştur
    const gameQuestions = await Promise.all(
      questions.map((q, index) =>
        prisma.gameQuestion.create({
          data: {
            gameId: id,
            questionId: q.id,
            order: index,
          },
        })
      )
    );

    // game status ACTIVE
    await prisma.game.update({
      where: { id },
      data: { status: "ACTIVE" },
    });

    res.json({
      message: "Game started",
      gameQuestions,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getNextQuestion = async (req, res) => {
  try {
    const { gameId, userId } = req.query;

    // kullanıcının kaç soru cevapladığını bul
    const answers = await prisma.answer.findMany({
      where: {
        userId,
        gameId,
      },
    });

    const nextOrder = answers.length;

    const gameQuestion = await prisma.gameQuestion.findFirst({
      where: {
        gameId,
        order: nextOrder,
      },
      include: {
        question: true,
      },
    });

    if (!gameQuestion) {
      return res.json({ message: "Game finished" });
    }

    // doğru cevabı gönderme!
    const { answer, ...safeQuestion } = gameQuestion.question;

    res.json({
      order: nextOrder,
      question: safeQuestion,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};