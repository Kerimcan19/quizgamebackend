import prisma from "../config/db.js";

export const getLeaderboard = async (req, res) => {
  try {
    const leaderboard = await prisma.gamePlayer.groupBy({
      by: ["userId"],
      _sum: {
        score: true,
      },
      orderBy: {
        _sum: {
          score: "desc",
        },
      },
    });

    // user bilgilerini ekle
    const result = await Promise.all(
      leaderboard.map(async (item) => {
        const user = await prisma.user.findUnique({
          where: { id: item.userId },
        });

        return {
          userId: item.userId,
          username: user.username,
          totalScore: item._sum.score,
          credits: user.credits,
        };
      })
    );

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};