import prisma from "../config/db.js";

export const sendFriendRequest = async (req, res) => {
  try {
    const { senderId, receiverId } = req.body;

    if (senderId === receiverId) {
      return res.status(400).json({ message: "Cannot send request to yourself" });
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { senderId, receiverId },
          { senderId: receiverId, receiverId: senderId },
        ],
      },
    });

    if (existing) {
      return res.status(400).json({ message: "Friend request already exists" });
    }

    const friendship = await prisma.friendship.create({
      data: {
        senderId,
        receiverId,
        status: "PENDING",
      },
    });

    res.json(friendship);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const acceptFriendRequest = async (req, res) => {
  try {
    const { id } = req.params;

    const friendship = await prisma.friendship.findUnique({
      where: { id },
    });

    if (!friendship) {
      return res.status(404).json({ message: "Friend request not found" });
    }

    if (friendship.status !== "PENDING") {
      return res.status(400).json({ message: "Request is not pending" });
    }

    const updated = await prisma.friendship.update({
      where: { id },
      data: { status: "ACCEPTED" },
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const rejectFriendRequest = async (req, res) => {
  try {
    const { id } = req.params;

    const friendship = await prisma.friendship.findUnique({
      where: { id },
    });

    if (!friendship) {
      return res.status(404).json({ message: "Friend request not found" });
    }

    if (friendship.status !== "PENDING") {
      return res.status(400).json({ message: "Request is not pending" });
    }

    const updated = await prisma.friendship.update({
      where: { id },
      data: { status: "REJECTED" },
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getFriends = async (req, res) => {
  try {
    const { userId } = req.params;

    const friendships = await prisma.friendship.findMany({
      where: {
        status: "ACCEPTED",
        OR: [
          { senderId: userId },
          { receiverId: userId },
        ],
      },
      include: {
        sender: { select: { id: true, username: true, email: true } },
        receiver: { select: { id: true, username: true, email: true } },
      },
    });

    const friends = friendships.map(f =>
      f.senderId === userId ? f.receiver : f.sender
    );

    res.json(friends);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getPendingRequests = async (req, res) => {
  try {
    const { userId } = req.params;

    const pendingRequests = await prisma.friendship.findMany({
      where: {
        receiverId: userId,
        status: "PENDING",
      },
      include: {
        sender: { select: { id: true, username: true, email: true } },
      },
    });

    res.json(pendingRequests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const searchUsers = async (req, res) => {
  try {
    const { username } = req.query;

    if (!username || username.length < 2) {
      return res.json([]);
    }

    const users = await prisma.user.findMany({
      where: {
        username: {
          contains: username,
          mode: "insensitive",
        },
      },
      select: { id: true, username: true, email: true },
      take: 10,
    });

    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
