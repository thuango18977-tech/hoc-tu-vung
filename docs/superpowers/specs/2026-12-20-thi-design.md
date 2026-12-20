# Thì (tenses) under Ngữ pháp — design

**Intent.** Thuan wants the 8 tense units of the book "Tiếng Anh cho người bắt đầu" (Units 5–12) rebuilt as a practice
section inside Ngữ pháp, focused on grammar and writing.

**Decided by the user (2026-12-20).**
- 8 tenses: hiện tại đơn, hiện tại tiếp diễn, hiện tại hoàn thành, quá khứ đơn, quá khứ tiếp diễn, quá khứ hoàn thành,
  tương lai đơn, tương lai gần (be going to).
- Content is NOT copied from the book (the site and repo are public): theory is rewritten in our own words and every exercise
  is new, written in the book's exercise types.
- Each tense has: Lý thuyết, Bài tập, Đọc hiểu (Reading kept), Viết. Listening and speaking is dropped.

**Approaches considered.** (1) Verbatim text in a private import file; (2) own rewrite bundled in the app (chosen by the user);
(3) verbatim on the public site (rejected: copyright).

**Design.**
- Ngữ pháp page gets a "Thì" grid of 8 cards (with % done); each opens `/grammar/tenses/:id` with 4 tabs.
- Lý thuyết: uses (each with EN example + VI), formulas (+ / − / ?), spelling notes, signal words.
- Exercises are worksheets like the book: a section of questions, "Chấm bài" grades them all, each wrong answer shows
  the right one; "Làm lại" resets. Types: gap fill (verb in brackets, do/does…, cloze), multiple choice, True/False,
  full sentence (from cues, word order, find the mistake, rewrite, translate VI→EN), paragraph/letter.
- Sentences are graded against accepted answers (case, punctuation, contractions, tiny typos ignored).
- Paragraph: word count vs target, LanguageTool/Claude grader already in the app lists mistakes, plus a check that the
  paragraph uses the tense.
- Best score per section kept in localStorage (`tense-progress`); not in SRS.
- Example sentences positive only (standing user rule). Exercise answers are written and checked by Claude (the book has no key).
