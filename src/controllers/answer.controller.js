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
        where: {
          userId,
          gameId,
        },
        data: {
          score: newScore,
        },
      });
    }

    res.json({
      isCorrect,
      points: earnedPoints,
      answer: savedAnswer,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};