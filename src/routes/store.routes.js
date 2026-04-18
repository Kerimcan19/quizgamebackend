import express from "express";
import {
  createItem,
  getItems,
  buyItem
} from "../controllers/store.controller.js";

const router = express.Router();

router.post("/", createItem);
router.get("/", getItems);
router.post("/buy", buyItem);

export default router;