# Studying with Aura Learn

[Setup and AI sign-in](README.md) · [Privacy and accounts](PRIVACY.md)

## Study a derivation

Choose Derive and paste a derivation with one step per line. For example, try the following.

```
2*x + 6 = 10
2*x = 4
x = 2
```

Open Knowledge map to compare the equations. Choose Study steps, hide the answer and reconstruct the result. Rebuild sequence tests the original ordering of a selected set of eight lines. Full reconstruction compares all of the source, including blank lines and indentation, with normalised line endings. In Exact recall mode, card answers require an exact match. Other modes allow self-assessment. A hint counts as a cued attempt and schedules another try.

## Study a chapter

Use **Add files** to select multiple originals at once, drag them onto the lesson creator or paste an image. **Add note** creates a separate editable text block. Mix as many as you need with your main question. The Saved indicator confirms the draft has finished writing to browser storage. In a saved lesson, open **Original materials** to preview or download each original. Edit source loads the prompt and attachments for reuse.

There is no 80,000-character cutoff. Available browser storage, memory and ChatGPT input limits still apply. The local AI transport rejects encoded JSON requests above 100 MiB instead of truncating them. Model and service limits may be smaller. Use smaller groups if necessary.

- ChatGPT lessons send small PDF sets, supported Office documents and images as attachments. For PDF groups above 4 MiB, Aura extracts selectable text locally where available. This can lose diagrams, scanned pages and formula layout. Add key diagrams separately or use smaller groups. TXT, Markdown, CSV and JSON can also be sent as files. Other text formats and notes contribute their contents. Exact recall needs readable source text to validate quotations. AI file compatibility depends on the selected model.
- Local lessons read text and selectable PDF content without inserting it into the prompt. Inspect extracted equations and layout. Use ChatGPT Understand mode for scans.
- Audio and video use local browser playback when the codec is supported. Pause a video in the draft preview and choose Attach frame to add a PNG. Choose Transcribe for local Whisper recognition, then edit the timestamped transcript and save it as a note. Local decoding accepts recordings up to 2 GiB with decoded mono WAV below 1 GiB. Check numbers, equations and technical terms against the recording. Recordings are not automatically transcribed or sent. Unrecognised formats are saved for download only.

For topic-only input, select an AI model first. AI generation sends the current text, mode and aggregate study performance to the selected provider. The misses action also sends missed questions. Section generation sends the selected set. These actions use your plan subject to limits and credit settings. Lesson size varies with the material. You can switch back to local mode at any time. Check generated answers against course materials.

## One session for a subject

Open a saved session and choose **Add material to this session**. The composer shows the destination and retains the session mode. Start with a clean draft or check that any attached material and draft chat belong in this session. Add files, links, transcripts or notes and choose **Add AI chapter**. Use **Use a new session** to detach the draft before generating. Adding preserves the existing steps and their schedules.

Open **Topics, formulas & derivations** to filter by skill type or recall status, search for an equation and study or test the selection. Earlier sessions use titles inferred from their cards. New AI chapters request an explicit subtopic list. A chapter with unmapped items may use one additional request to teach those items. If anything remains unmapped, check **Needs teaching** and use **Teach in depth**. The index cannot detect every omission, so compare it with your syllabus and source. Recall history stores new rated answers locally in the session. The delayed indicator requires a successful unaided latest attempt at least a day after the preceding attempt for each linked card. It does not measure professional expertise.

## Session guide

An AI session contains chapters with a teaching walkthrough, background, worked application, common errors, reconstruction cues, connections, checks and limitations when provided by the model. Jump to a chapter to read or practise its steps. The first step opens the full explanation. Each chapter can have its own simulation. Earlier sessions retain their original content. Use Teach in more detail to extend them.

Compare with source links matching evidence quotes to practice steps. This is a text match, not a guarantee of understanding or full coverage. Unreferenced sections are flagged for review. Missing quotes do not cause the lesson to be regenerated. File-only inputs may lack comparable text. Inspect diagrams using Original materials, then choose Teach this page with AI in a saved PDF preview. That action sends the displayed page as an image and saves the image and teaching in the same session. It is unavailable in Exact recall.

Teach this passage, chapter expansions, targeted work on misses and single-session follow-up practice add chapters to the existing session. Mixed-session follow-ups remain separate. Submitted GTU practice answers, references and saved marks appear in the session’s GTU practice history. An unfinished paper, its optional reminder and its answers stay attached to the session. Choose Resume GTU paper to continue. Full reconstruction also restores the typed draft. Keep the same browser profile and site data.

## Import and generation recovery

Choose Add link and enter public HTTPS addresses on separate lines. Pages import as text snapshots, YouTube videos use available public captions, and direct downloads become attachments. Sign-in pages and private hosts are unsupported. Limits are 512 MiB per download and 16 MiB per HTML page. See Optional media tools for setup.

Long material uses two simultaneous requests, or up to three ChatGPT requests for ten or more parts. Use Study saved parts on Home to read cached chapters and practise ungraded recall offline. During generation the reader shows available chapters, live drafts from active ChatGPT parts as they arrive, and original source text. A draft can contain incomplete steps. Keep the tab open during generation. The completed session includes the graded practice tools. The progress dialog shows elapsed time, received characters and finished parts. After an interruption choose Retry, or reopen the same browser and start again with the unchanged draft, mode, preferences and model. Keep the original attachments in place since replacing them changes their IDs. A completed lesson replaces its temporary progress. Discard progress removes the paused job’s cached results. Cancel stops this job and keeps completed parts. A network failure, expired login or quota error does not trigger recursive retries. Explicit size failures may subdivide a part. A ChatGPT request with no response activity for 150 seconds can time out. This does not limit study time.

Antigravity ACP is optional and requires a signed-in agy CLI. Selecting it sends study material to that provider. Workspace files are temporary. Aura declines arbitrary permission requests. Some file types may require another engine or extracted text.

## AI tutor

Open AI tutor while studying to request a hint, after checking an answer for feedback, in the lab for predictions, or after submitting a mock paper to review your work. During an active recall question, asking the tutor counts as using a hint. The tutor is unavailable until a practice paper is submitted. Select a suggested question or write your own. Check What gets sent before submitting. Context can include source material, current answers, lab inputs, submitted paper, recent performance and up to 20 recent exchanges in that lesson.

The browser keeps lesson conversations, tutor explanations, study notes and a matching draft conversation in IndexedDB. Study memory lets you set preferences shared across lessons. Lesson notes and conversations stay attached to their lesson. Automatic guidance may include the last ten exchanges. These features do not update ChatGPT account memory. It can reuse the same question in an unchanged context. Ask afresh requests another answer. For a repeated lesson using the same input, mode and model you can resume the saved session or request a new one. Scheduling, exact comparison, algebra checks, interactive calculations and saved lesson review run locally.

## Choose a practice tool

- **Adaptive path** prioritises missed and due steps. It uses recent accuracy and response time to select 2–12 steps for a roughly five-minute set. The path follows earlier dependencies and skips current successes. It is a heuristic and cannot guarantee the shortest path.
- **Knowledge map** groups repeated terms and structurally matching formulas across sessions. Local dependencies use shared words or sequence. Edit prerequisites to correct the order. AI lessons can include analogies and limitations. Similar syntax alone does not establish the same physical meaning.
- **Memory city** uses a 2D building per session, a room per eight steps and an object per step. Choose an object, reveal its association, write a personal story, then use Test room to retrieve from the object alone.
- **Simulation lab** offers motion, resistance, induction, oscillation, binary search and custom equations. Try Linked equations with a=F/m, v=u+a*t and s=u*t+a*t^2/2 on separate lines. Move F to see dependent results. Use single-letter variables and explicit products. The plot samples values, so inspect discontinuities. The calculator assumes a consistent system of units. It does not run arbitrary programs, solve simultaneous equations or enforce physical domains.
- **Verify a transformation** accepts polynomial expressions or equations with numeric constant denominators. It compares exact polynomial coefficients or checks if equation residuals differ by a nonzero constant factor. It cannot check every proof, identity or assumption. Leave unsupported transformations for manual review.
- **GTU mock paper** creates untimed practice from session questions, prioritising low estimated recall. Set marks and an optional time reminder, submit answers and self-mark against the supplied references. Incomplete answers enter review. The paper and marking scheme are unofficial.

## Understand the progress data

A missed item gets one in-session retry. A miss schedules review in five minutes. After success an experimental exponential decay model estimates when recall will fall to 85%. Its half-life changes with prior delay, success and pace. The forecast is a tentative estimate, not a measured probability of remembering. Review presents due items in groups of 12, continuing through the queue automatically.

Study randomly varies visual stories, symbols, reasoning and initials at first. The next attempt after a gap of at least one hour can contribute to that cue’s results. After four observations per cue the system favours the strongest observed result while continuing to explore. Self-grading, cue switching, topic difficulty and delay confound the comparison. A controlled experiment would be required to establish a causal gain. Exam scores are recorded separately.

## Guided practice

Select a model in AI settings to enable guided practice. During study choose Teach this step, Simplify or New example. During recall AI hint counts as assistance. If you enable Auto feedback for the chosen provider in an AI-generated session, Check answer sends a non-empty unmatched answer and relevant step to the selected provider unless exact recall is selected or a local polynomial check confirms equivalence. Toggle Auto feedback in AI settings. You decide the final recall rating. Plan my next practice sends the completed set of attempts for personalised suggestions. AI guidance uses plan allowance and can make mistakes.

## Accuracy and timing

Check solution with AI sends the original material and proposed solution for a second review. It uses your plan. A second AI response can still miss mistakes. Exact text differences only apply in Exact recall. For other modes you judge meaning and can request AI feedback. Recall time stops when you check your answer, so reading feedback does not count against your speed.

## Focus sessions and daily practice

Home suggests unfinished practice first, followed by due reviews or a short session. The landscape card opens that activity. Edit the display name with the avatar. The optional daily target never stops practice. The daily goal starts at five different steps recalled unaided and can be changed using Edit. The past seven days use local calendar dates. Repeated successes on the same step count once per day.

Use Pause or Escape whenever you want. Use Command+Enter or Ctrl+Enter to start a lesson, advance during study or check an answer. Save & exit keeps one checkpoint per lesson and another for review in this browser, including the typed draft and attempt results. Open the lesson and choose Resume saved step to return to it. After finishing, choose a new AI practice set based on missed questions or a harder challenge. This optional action sends the selected questions, reference answers and attempts to ChatGPT.


## Open-ended study

Use the sliders icon on Home or in a lesson to choose Warm paper, Morning mist or Night forest for practice, adjust text size, show elapsed time or change automatic continuation. Practice progresses from study to recall and continues through the remaining sets in your chosen topic. Turning off automatic continuation adds a Continue learning button between sets. After the last set you can repeat the material or retry unresolved steps as often as you like. No break is forced and exam reminders never submit answers. ChatGPT plan, input size and browser storage limits still apply.
