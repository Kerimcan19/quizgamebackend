import prisma from "../config/db.js";

const QUESTION_COUNT = 5;
////////////////////
/// CREATE GAME
////////////////////
export const createGame = async (req, res) => {
  try {
    const game = await prisma.game.create({
      data: {
        status: "WAITING",
      },
    });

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

    const players = await prisma.gamePlayer.findMany({
      where: { gameId: id },
    });

    // kazananı bul
    const winner = players.sort((a, b) => b.score - a.score)[0];

    // kredi ver
    await prisma.user.update({
      where: { id: winner.userId },
      data: {
        credits: {
          increment: 10,
        },
      },
    });

    await prisma.game.update({
      where: { id },
      data: {
        status: "FINISHED",
      },
    });

    res.json({
      message: "Game finished",
      winner,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const startGame = async (req, res) => {
  try {
    const { id } = req.params; // gameId

    // random soruları çek
    const questions = await prisma.question.findMany({
      take: QUESTION_COUNT,
      orderBy: {
        createdAt: "desc", // şimdilik random yerine bu
      },
    });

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