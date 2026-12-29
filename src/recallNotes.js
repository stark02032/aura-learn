function lessonOwner() {
  if ($("main progress")) return queue?.[index]?.d;
  if ($(".done") && review) return null;
  if ($("main .study")) return deck;
  return null;
}
function savedMemory(d) {
  return {
    preferences: db.preferences || "",
    lessonNotes: d?.privateNotes || "",
  };
}
function memoryPanel(d) {
  const turns = d.dialogue || [],
    help = d.explanations || [];
  return `<details class="panel savedAI"><summary>${icon("brain")} Study memory · ${turns.length} messages from your tutor · ${help.length} explanations</summary>
 <p>Stored in this browser. Your latest 20 tutor exchanges and lesson notes can accompany new questions in this lesson.</p>
 <div class="line">${btn("lessonNotes", "Lesson notes", "notebook-pen", "outline")}${cloud ? btn("tutor", "Continue conversation", "sparkles", "primary") : ""}${turns.length || help.length ? btn("forgetChat", "Clear history", "trash-2", "outline") : ""}</div>
 ${d.privateNotes ? `<div class="hint">${esc(d.privateNotes)}</div>` : ""}
 ${[...turns, ...help]
   .sort((a, b) => b.at - a.at)
   .map(
     (t) =>
       `<details><summary>${esc(t.label || t.question)}</summary><div class="content">${math(t.text)}</div></details>`,
   )
   .join("")}</details>`;
}
function memoryEditor(lesson) {
  const data = lesson ? deck.privateNotes : db.preferences;
  pop(
    lesson ? "Remember for this lesson" : "Remember across lessons",
    `${lesson ? "Add corrections, learning goals or reminders for this topic." : "Choose what you want the tutor to use in every lesson, such as your course, language and preferred depth. Other lessons’ chats stay separate."}
 <textarea id="memoryText" rows="7" placeholder="What should your tutor remember?">${esc(data || "")}</textarea>
 <small>Saved on this browser and included in relevant AI requests. Save an empty note to forget it. This does not change provider account memory.</small>`,
    btn("close", "Cancel") +
      btn(
        lesson ? "saveLessonNote" : "savePreference",
        "Save",
        "check",
        "primary",
      ),
  );
}
async function memoryAction(act) {
  if (act === "preferences" || act === "lessonNotes")
    return memoryEditor(act === "lessonNotes");
  if (act === "forgetChat")
    return pop(
      "Clear saved AI history?",
      "Remove this lesson’s saved conversation and explanations from this browser. Your personal notes and progress stay.",
      btn("close", "Cancel") +
        btn("confirmForget", "Clear", "trash-2", "primary"),
    );
  if (act === "confirmForget") {
    deck.dialogue = [];
    deck.explanations = [];
    currentTutor = null;
    guideCache.clear();
  }
  if (act === "savePreference") db.preferences = $("#memoryText").value.trim();
  if (act === "saveLessonNote")
    deck.privateNotes = $("#memoryText").value.trim();
  await save();
  modal.close();
  if (act !== "savePreference") openDeck(deck);
}
function recordGuide(owner, action, context, text) {
  if (!owner) return;
  const label = {
    explain: "Step explanation",
    simpler: "Simpler explanation",
    example: "Worked example",
    feedback: "Answer feedback",
    audit: "Solution review",
    recap: "Practice plan",
    nudge: "Recall hint",
  }[action];
  const entry = {
    label: label + (context.step ? " · Step " + context.step : ""),
    text,
    at: Date.now(),
  };
  const list = (owner.explanations ??= []);
  if (!list.some((x) => x.label === entry.label && x.text === text)) {
    list.push(entry);
    save();
  }
}
