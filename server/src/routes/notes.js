import { Router } from "express";
import Note from "../models/Note.js";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const notes = await Note.findMany({ orderBy: { createdAt: "desc" } });
    res.json(notes);
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const title = req.body?.title;
    const body = req.body?.body ?? "";
    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 120 ||
      typeof body !== "string" ||
      body.trim().length > 2000
    ) {
      return res.status(400).json({ message: "Title and body must be valid strings within the allowed lengths" });
    }

    const note = await Note.create({
      data: { title: title.trim(), body: body.trim() }
    });
    res.status(201).json(note);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!/^c[a-z0-9]{24}$/.test(req.params.id)) {
      return res.status(400).json({ message: "Invalid note ID" });
    }

    const result = await Note.deleteMany({ where: { id: req.params.id } });
    if (result.count === 0) {
      return res.status(404).json({ message: "Note not found" });
    }
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default router;
