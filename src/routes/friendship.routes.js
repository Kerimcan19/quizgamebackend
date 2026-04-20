import express from "express";
import {
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  getFriends,
  getPendingRequests,
  searchUsers,
} from "../controllers/friendship.controller.js";

const router = express.Router();

router.get("/search/users", searchUsers);
router.post("/request", sendFriendRequest);
router.post("/accept/:id", acceptFriendRequest);
router.post("/reject/:id", rejectFriendRequest);
router.get("/:userId", getFriends);
router.get("/pending/:userId", getPendingRequests);

export default router;
