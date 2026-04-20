import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.routes.js";
import questionRoutes from "./routes/question.routes.js";
import gameRoutes from "./routes/game.routes.js";
import answerRoutes from "./routes/answer.routes.js";
import storeRoutes from "./routes/store.routes.js";
import leaderboardRoutes from "./routes/leaderboard.routes.js";
import friendshipRoutes from "./routes/friendship.routes.js";
import adminQuestionRoutes from "./routes/admin.question.routes.js";
import adminStoreRoutes from "./routes/admin.store.routes.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/auth", authRoutes);
app.use("/questions", questionRoutes);
app.use("/games", gameRoutes);
app.use("/answers", answerRoutes);
app.use("/store", storeRoutes);
app.use("/leaderboard", leaderboardRoutes);
app.use("/friends", friendshipRoutes);

app.use("/admin/questions", adminQuestionRoutes);
app.use("/admin/store", adminStoreRoutes);

export default app;