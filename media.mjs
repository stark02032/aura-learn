import fs from "node:fs";
import os from "node:os";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";

let importing = false,
  transcribing = false;
const python =
  process.env.AURA_PYTHON ||
  (process.platform === "win32" ? "python" : "python3");
const limited = (limit) => {
  let n = 0;
  return new Transform({
    transform(chunk, enc, cb) {
      n += chunk.length;
      if (n > limit) cb(Error("Size limit"));
      else cb(null, chunk);
    },
  });
};
function run(program, args, res, timeout = 0, source = "") {
  const child = spawn(program, args, {
    timeout,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const abort = () => child.kill();
  res.once("close", abort);
  let error = "";
  child.stderr.on("data", (s) => {
    if (error.length < 500) error += s.toString();
  });
  child.stdin.on("error", () => {});
  child.stdin.end(source);
  const result = new Promise((resolve) => {
    child.on("error", () => resolve({ code: 1, error: "Helper unavailable." }));
    child.on("close", (code) => {
      res.off("close", abort);
      resolve({ code, error });
    });
  });
  return { result, child };
}
export async function handleMedia(path, req, res, json) {
  const link = path === "/import-link";
  if (link ? importing : transcribing)
    return json({
      error: "Another import of this kind is running. Please wait.",
    });
  let folder;
  try {
    folder = fs.mkdtempSync(os.tmpdir() + "/aura-material-");
    const input = folder + "/original";
    if (link) {
      importing = true;
      let data = "";
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 32768) throw Error();
      }
      const { url } = JSON.parse(data);
      if (typeof url !== "string") throw Error();
      const { child, result } = run(
        python,
        ["-I", "-X", "utf8", "media.py"],
        res,
        120000,
        url,
      );
      const dest = fs.createWriteStream(input, { mode: 0o600 });
      try {
        await pipeline(child.stdout, limited(512 * 1024 * 1024), dest);
      } catch {
        child.kill();
        return json({
          error:
            "This download failed or exceeded 512 MB. Attach the file directly instead.",
        });
      }
      const { code, error } = await result;
      if (code !== 0)
        return json({
          error:
            error.trim().slice(0, 240) ||
            "The link did not respond. Try a direct URL.",
        });
      const head = Buffer.alloc(4096);
      const fd = fs.openSync(input, "r");
      fs.readSync(fd, head);
      fs.closeSync(fd);
      const start = head.indexOf(10) + 1;
      if (!start || fs.statSync(input).size <= start) throw Error();
      const meta = JSON.parse(head.subarray(0, start - 1).toString());
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Disposition", "attachment");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Aura-File", encodeURIComponent(JSON.stringify(meta)));
      await pipeline(fs.createReadStream(input, { start }), res);
      return;
    }
    transcribing = true;
    const wav = folder + "/audio.wav",
      prefix = folder + "/words";
    const whisper =
      process.platform === "win32"
        ? ".media/whisper-cli.exe"
        : ".media/whisper-cli";
    const dir = ".media/packages/imageio_ffmpeg/binaries/";
    if (
      !fs.existsSync(".media/ggml-base.bin") ||
      !fs.existsSync(whisper) ||
      !fs.existsSync(dir)
    )
      return json({
        error:
          "Install the optional transcription tools described in README.md, then retry.",
      });
    const ffmpeg =
      dir + fs.readdirSync(dir).find((n) => n.startsWith("ffmpeg-"));
    await pipeline(
      req,
      limited(2 * 1024 ** 3),
      fs.createWriteStream(input, { mode: 0o600 }),
    );
    const decode = run(
      ffmpeg,
      [
        "-nostdin",
        "-loglevel",
        "error",
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,flac,mp3,wav,ogg,aac,aiff,caf,asf,mpeg,mpegts,amr",
        "-i",
        input,
        "-map",
        "0:a:0",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        "-fs",
        "1073741824",
        wav,
      ],
      res,
    );
    decode.child.stdout.resume();
    if ((await decode.result).code !== 0)
      return json({
        error: "No readable audio track. Try WAV, MP3, M4A, WebM or MP4.",
      });
    if (fs.statSync(wav).size >= 1073741824)
      return json({
        error: "Use a shorter recording. No partial transcript was saved.",
      });
    const lang = ["en", "hi", "gu", "mr", "auto"].includes(
      req.headers["x-language"],
    )
      ? req.headers["x-language"]
      : "auto";
    const speech = run(
      whisper,
      [
        "-m",
        ".media/ggml-base.bin",
        "-l",
        lang,
        "-t",
        "4",
        "-osrt",
        "-of",
        prefix,
        "-f",
        wav,
      ],
      res,
    );
    speech.child.stdout.resume();
    if ((await speech.result).code !== 0) throw Error();
    const text = fs.readFileSync(prefix + ".srt", "utf8").trim();
    if (!text)
      return json({
        error: "No speech was detected. Try a clearer recording.",
      });
    json({ text });
  } catch {
    if (!res.headersSent && !res.destroyed)
      json({
        error: link
          ? "Could not import that public page. Try a direct link or paste the source."
          : "Local transcription failed. Check the recording and available disk space.",
      });
  } finally {
    if (link) importing = false;
    else transcribing = false;
    if (folder) fs.rmSync(folder, { recursive: true, force: true });
  }
}
