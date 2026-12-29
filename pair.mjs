import { issueCode } from "./pairing.mjs";
const provider = process.argv[2]?.toLowerCase() || "gemini";
if (!["gemini", "chatgpt"].includes(provider)) {
  console.error("Run npm run pair -- chatgpt or npm run pair -- gemini");
  process.exitCode = 1;
} else {
  console.log(
    provider === "gemini"
      ? "Gemini · Check that Antigravity is signed in to your own Google account."
      : "ChatGPT · Sign in to your own OpenAI account after pairing.",
  );
  console.log(
    "Enter this code only in your own Aura Learn window. It works once within five minutes. Never share it.",
  );
  console.log(issueCode(provider));
}
