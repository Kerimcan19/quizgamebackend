import express from "express";
import {
  createGame,
  getGames,
  getGameById,
  joinGame,
  finishGame,
  startGame,
  getNextQuestion,
  getPrivateGamesByFriends
} from "../controllers/game.controller.js";

const router = express.Router();

router.post("/", createGame);        // oyun oluştur
router.get("/", getGames);           // tüm oyunlar
router.get("/private/:userId", getPrivateGamesByFriends); // arkadaşların özel oyunları
router.get("/:id", getGameById);     // oyun detayı
router.post("/:id/join", joinGame);  // oyuna katıl
router.post("/:id/finish", finishGame); // oyunu bitir
router.post("/:id/start", startGame);
router.get("/next-question", getNextQuestion);

export default router;