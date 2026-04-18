import prisma from "../config/db.js";

export const createQuestion = async (req, res) => {
  const { question, options, answer } = req.body;

  const q = await prisma.question.create({
    data: { question, options, answer },
  });

  res.json(q);
};

export const getQuestions = async (req, res) => {
  const data = await prisma.question.findMany();
  res.json(data);
};

export const updateQuestion = async (req, res) => {
  const { id } = req.params;

  const updated = await prisma.question.update({
    where: { id },
    data: req.body,
  });

  res.json(updated);
};

export const deleteQuestion = async (req, res) => {
  const { id } = req.params;

  await prisma.question.delete({
    where: { id },
  });

  res.json({ message: "deleted" });
};