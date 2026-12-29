const guideCache = new Map();
const guideRequests = {
  audit:
    "Review this worked solution critically. Solve the original problem independently, compare every important step, verify assumptions, units, signs and boundary cases. Point out omitted subparts or uncertain claims, and give corrections with supporting calculations. Do not claim verification you cannot perform.",
  explain:
    "Teach the idea behind the current step from first principles. Connect it to the preceding step if relevant. Give a fully worked example and finish with a question that tests understanding.",
  simpler:
    "Use a different, simpler explanation of this step with a concrete analogy and its limits. Break down the hardest part. Do not skip reasoning.",
  example:
    "Create and solve a new application of the same idea. Explain each transition. End with a slightly different practice problem for me.",
  nudge:
    "Give a hint during active recall. Offer only the next small clue as a question, without the answer, completed expression or solution.",
  feedback:
    "Assess the typed attempt for meaning and correctness independently. Accept valid alternative wording and equivalent expressions. Identify the first actual mistake if present and show how to repair it. If the reference is incorrect, say so. End with one short transfer question. Do not invent errors.",
  recap:
    "Use this session's actual attempts to plan my next practice. Explain the most important weakness or give a harder transfer problem if everything was recalled. Include a short retrieval exercise.",
};
function guideBox(actions, automatic = false) {
  if (!cloud) return "";
  return `<section class="guide"><div class="eyebrow">${icon("sparkles")} ${isGemini(model) ? "Gemini" : "ChatGPT · " + esc(model)}</div><div class="guideText" role="status"></div><div class="line">${actions.map(([id, label]) => btn("guide:" + id, label, "", "chip")).join("")}${btn("tutor", "Ask a question", "message-circle", "chip")}</div><small>${actions[0]?.[0] === "audit" ? "Shares your source and solution for a second AI review. Check important results independently." : automatic ? "Check answer sends unmatched attempts for AI feedback." : "AI requests share the relevant step and attempt with your AI engine."}</small></section>`;
}
const autoFeedback = (d) =>
  cloud &&
  d.subject === "AI session" &&
  d.mode !== "Exact recall" &&
  sessionStorage.getItem(feedbackKey(isGemini(model))) === "on";
let sessionResults = [];
function guideInfo(action) {
  if (action === "audit")
    return {
      originalProblem: deck.source,
      proposedSolution: deck.solution,
      checks: deck.checks,
      limitations: deck.limitations,
    };
  if (action === "recap") return { results: sessionResults };
  const { c, d } = queue[index],
    n = d.cards.indexOf(c);
  return {
    lesson: d.title,
    mode: d.mode,
    step: n + 1,
    previous: n ? d.cards[n - 1].a : null,
    question: c.q,
    problemContext:
      chapterFor(d, c)?.source ||
      (d.subject === "AI session" && d.source ? d.source : undefined),
    answer: c.a,
    explanation: c.why,
    evidence: c.evidence,
    attempt: $("#answer")?.value,
    misses: c.misses || 0,
  };
}
async function runGuide(action) {
  const box = $(".guide"),
    target = $(".guideText");
  if (!box || !cloud || !guideRequests[action] || box.dataset.loading) return;
  const owner = lessonOwner();
  const context = { ...guideInfo(action), ...savedMemory(owner) };
  const answering = $("#answer");
  const key = JSON.stringify([
    model,
    action,
    context,
    action === "audit" ? deck.id : null,
  ]);
  box.dataset.loading = "1";
  target.textContent = "Preparing guidance…";
  try {
    let text = guideCache.get(key);
    if (!text) {
      const files =
        action === "audit"
          ? (
              await material(
                deck.source,
                (deck.attachments || []).filter(
                  (x) =>
                    ["Image", "Office"].includes(x.kind) ||
                    (x.kind === "PDF" &&
                      !deck.source?.includes("--- " + x.file.name + " ---")) ||
                    (x.kind === "Text" &&
                      x.file.size <= 18000 &&
                      /\.(txt|md|csv|json)$/i.test(x.file.name)),
                ),
                true,
              )
            ).files
          : [];
      const response = await api("tutor", {
        files,
        model,
        context,
        history: (owner?.dialogue || [])
          .slice(-10)
          .map(({ question, text }) => ({ question, text })),
        question: guideRequests[action],
      });
      text = response.text;
      if (!text) throw Error("No feedback received.");
      if (guideCache.size >= 200)
        guideCache.delete(guideCache.keys().next().value);
      guideCache.set(key, text);
      recordGuide(owner, action, context, text);
    }
    if (target.isConnected) {
      if (answering && !answering.readOnly) {
        usedHint = true;
        updateCheckpoint();
      }
      target.innerHTML = math(text);
    }
  } catch (e) {
    target.textContent = e.message + " You can keep studying and retry.";
    if (usageError(e.message))
      target.insertAdjacentHTML("beforeend", " " + manageUsage());
  } finally {
    delete box.dataset.loading;
  }
}
