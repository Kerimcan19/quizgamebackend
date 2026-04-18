import prisma from "../config/db.js";

export const submitAnswer = async (req, res) => {
  try {
    const { userId, questionId, gameId, answer, time } = req.body;

    const existing = await prisma.answer.findFirst({
  where: {
    userId,
    questionId,
    gameId,
  },
});

if (existing) {
  return res.status(400).json({ message: "Already answered" });
}

    // soruyu bul
    const question = await prisma.question.findUnique({
      where: { id: questionId },
    });

    if (!question) {
      return res.status(404).json({ message: "Question not found" });
    }

    // doğru mu?
    const isCorrect = question.answer === answer;

    // score hesaplama
    let score = 0;

    if (isCorrect) {
      score = Math.max(100 - time, 10); // min 10 puan
    }

    // cevabı kaydet
    const savedAnswer = await prisma.answer.create({
      data: {
        userId,
        questionId,
        gameId,
        isCorrect,
        time,
      },
    });

    // oyuncu skorunu güncelle
    await prisma.gamePlayer.updateMany({
      where: {
        userId,
        gameId,
      },
      data: {
        score: {
          increment: score,
        },
      },
    });

    res.json({
      isCorrect,
      score,
      answer: savedAnswer,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};