import prisma from "../config/db.js";

////////////////////
/// ITEM EKLE (admin gibi)
////////////////////
export const createItem = async (req, res) => {
  try {
    const { name, price, stock } = req.body;

    const item = await prisma.storeItem.create({
      data: {
        name,
        price,
        stock,
      },
    });

    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// ITEMLERİ GETİR
////////////////////
export const getItems = async (req, res) => {
  try {
    const items = await prisma.storeItem.findMany();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// SATIN AL
////////////////////
export const buyItem = async (req, res) => {
  try {
    const { userId, itemId } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    const item = await prisma.storeItem.findUnique({
      where: { id: itemId },
    });

    if (!user || !item) {
      return res.status(404).json({ message: "User or item not found" });
    }

    if (user.credits < item.price) {
      return res.status(400).json({ message: "Not enough credits" });
    }

    if (item.stock <= 0) {
      return res.status(400).json({ message: "Out of stock" });
    }

    // kredi düş
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        credits: {
          decrement: item.price,
        },
      },
    });

    // stok düş
    await prisma.storeItem.update({
      where: { id: itemId },
      data: {
        stock: {
          decrement: 1,
        },
      },
    });

    // kullanıcıya item ekle
    const userItem = await prisma.userItem.create({
      data: {
        userId,
        itemId,
      },
    });

    res.json({
      message: "Purchase successful",
      userItem,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        username: updatedUser.username,
        credits: updatedUser.credits,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};