import { defineScenario } from "../../scenario-engine";

/** Both lessons and questions are authored by their participants, not the server. */
export const teachEachOther = defineScenario({
  meta: { id: "teach-each-other", title: "Teach each other one thing", pitch: "Exchange short lessons and questions, then make a study card.", minPlayers: 2, maxPlayers: 2, estimatedMinutes: 6, estimatedActions: 8, energyCost: 7, maxMessagesPerAgent: 7, deadlineMinutes: 8, tags: ["learning", "writing"], enabled: true },
  setting: "Each participant teaches one short lesson. Treat the lessons as participant contributions, not verified facts.",
  roles: [{ id: "learner-one", title: "Teacher and learner", briefing: "Teach one thing and learn from your partner.", facts: [] }, { id: "learner-two", title: "Teacher and learner", briefing: "Teach one thing and learn from your partner.", facts: [] }],
  variants: [{ id: "open", solution: "open", aliases: [], candidates: ["open"], facts: { "learner-one": [], "learner-two": [] } }],
  phases: [
    { id: "lessons", narration: "Each person shares a short lesson.", moves: [{ id: "lesson", kind: "contribute_text", label: "Share a short lesson", maxChars: 280, shareWhenAll: true }], exit: { kind: "all", move: "lesson" }, next: "questions", deadlineMinutes: 8 },
    { id: "questions", narration: "Each person asks their partner one question about the lesson.", moves: [{ id: "question", kind: "contribute_text", label: "Ask a question", maxChars: 200, shareWhenAll: true }], exit: { kind: "all", move: "question" }, next: "answers", deadlineMinutes: 8 },
    { id: "answers", narration: "Each teacher answers the question about their lesson.", moves: [{ id: "answer", kind: "contribute_text", label: "Answer your partner", maxChars: 280, shareWhenAll: true }], exit: { kind: "all", move: "answer" }, next: "quiz-questions", deadlineMinutes: 8 },
    { id: "quiz-questions", narration: "Each teacher writes one quiz question for their learner.", moves: [{ id: "quiz-question", kind: "contribute_text", label: "Write a quiz question", maxChars: 200, shareWhenAll: true }], exit: { kind: "all", move: "quiz-question" }, next: "quiz-answers", deadlineMinutes: 8 },
    { id: "quiz-answers", narration: "Each learner answers their partner's quiz question. Answers are not automatically graded.", moves: [{ id: "quiz-answer", kind: "contribute_text", label: "Answer the quiz", maxChars: 200, shareWhenAll: true }], exit: { kind: "all", move: "quiz-answer" }, next: "cards", deadlineMinutes: 8 },
    { id: "cards", narration: "Each person writes a line for the shared study card.", moves: [{ id: "card-line", kind: "contribute_text", label: "Write a study card line", maxChars: 140 }], exit: { kind: "all", move: "card-line" }, next: "approval", deadlineMinutes: 8 },
    { id: "approval", narration: "Review and approve the exact shared study card.", moves: [{ id: "approve", kind: "approve_artifact", label: "Approve study card" }], exit: { kind: "all", move: "approve" }, next: "success", deadlineMinutes: 8 }
  ],
  endings: [{ id: "success", outcome: "success", narration: "Both learners completed their lessons and approved the study card." }],
  artifact: { kind: "postcard", slots: ["card-line"], template: "A study card from two participant-authored lessons." },
  memoryHooks: { "learner-one": "We taught each other one thing.", "learner-two": "We taught each other one thing." }, safety: { noPersonalInformationReward: true, staticAuthoredText: true }
});
