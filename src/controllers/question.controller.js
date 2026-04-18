import prisma from "../config/db.js";

////////////////////
/// CREATE
////////////////////
export const createQuestion = async (req, res) => {
  try {
    const { question, options, answer } = req.body;

    const newQuestion = await prisma.question.create({
      data: {
        question,
        options,
        answer,
      },
    });

    res.json(newQuestion);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// GET ALL
////////////////////
export const getQuestions = async (req, res) => {
  try {
    const questions = await prisma.question.findMany();
    res.json(questions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// GET BY ID
////////////////////
export const getQuestionById = async (req, res) => {
  try {
    const { id } = req.params;

    const question = await prisma.question.findUnique({
      where: { id },
    });

    if (!question) {
      return res.status(404).json({ message: "Question not found" });
    }

    res.json(question);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// UPDATE
////////////////////
export const updateQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    const { question, options, answer } = req.body;

    const updated = await prisma.question.update({
      where: { id },
      data: {
        question,
        options,
        answer,
      },
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

////////////////////
/// DELETE
////////////////////
export const deleteQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.question.delete({
      where: { id },
    });

    res.json({ message: "Deleted successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};