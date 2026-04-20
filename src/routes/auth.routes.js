import express from "express";
import { register, login, getMe } from "../controllers/auth.controller.js";
import jwt from "jsonwebtoken";

const router = express.Router();

// JWT middleware
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "No token provided" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.body.userId = decoded.id;
    next();
  } catch (err) {
    res.status(401).json({ message: "Invalid token" });
  }
};

router.post("/register", register);
router.post("/login", login);
router.get("/me", verifyToken, getMe);

export default router;