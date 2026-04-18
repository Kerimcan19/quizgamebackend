import prisma from "../config/db.js";

export const createItem = async (req, res) => {
  const item = await prisma.storeItem.create({
    data: req.body,
  });

  res.json(item);
};

export const getItems = async (req, res) => {
  const items = await prisma.storeItem.findMany();
  res.json(items);
};

export const updateItem = async (req, res) => {
  const { id } = req.params;

  const item = await prisma.storeItem.update({
    where: { id },
    data: req.body,
  });

  res.json(item);
};

export const deleteItem = async (req, res) => {
  const { id } = req.params;

  await prisma.storeItem.delete({
    where: { id },
  });

  res.json({ message: "deleted" });
};