#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const fake = process.argv.includes("--fake");
const packaged = process.argv.includes("--packaged");
const port = 9222 + Math.floor(Math.random() * 200);
const electron = packaged
  ? resolve(
      "dist",
      "win-unpacked",
      process.platform === "win32" ? "PicMe.exe" : "picme",
    )
  : resolve(
      "node_modules",
      "electron",
      "dist",
      process.platform === "win32" ? "electron.exe" : "electron",
    );

const child = spawn(
  electron,
  packaged ? [`--remote-debugging-port=${port}`] : [".", `--remote-debugging-port=${port}`],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...(packaged ? { PICME_CHANNEL: "development" } : {}),
      ...(fake ? { PICME_FAKE_BACKEND: "1" } : {}),
    },
    stdio: "ignore",
    windowsHide: true,
  },
);

async function waitForPage() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json`);
      if (response.ok) {
        const targets = await response.json();
        const page = targets.find((target) => target.type === "page");
        if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {
      // The debugging endpoint is not ready yet.
    }
    await sleep(300);
  }
  throw new Error("The Electron debugging endpoint did not become ready.");
}

function evaluate(webSocketUrl, expression) {
  return new Promise((resolvePromise, reject) => {
    const socket = new WebSocket(webSocketUrl);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("CDP evaluation timed out."));
    }, 10_000);

    socket.addEventListener("open", () => {
      socket.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: {
            expression,
            returnByValue: true,
            awaitPromise: true,
          },
        }),
      );
    });

    socket.addEventListener("message", (event) => {
      const data = JSON.parse(event.data);
      if (data.id !== 1) return;
      clearTimeout(timer);
      socket.close();
      if (data.error) reject(new Error(JSON.stringify(data.error)));
      else resolvePromise(data.result?.result?.value ?? "");
    });

    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("CDP socket error."));
    });
  });
}

try {
  const webSocketUrl = await waitForPage();
  let text = "";
  let previous = "";
  let stable = 0;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    text = await evaluate(webSocketUrl, "document.body.innerText");
    if (text === previous) {
      stable += 1;
    } else {
      stable = 0;
      previous = text;
    }
    const loading =
      text.includes("Verificando runtime local") ||
      text.includes("Checking local runtime") ||
      text.includes("Detectando hardware") ||
      text.includes("Detecting hardware");
    if (!loading && stable >= 4 && text.trim().length > 20) break;
    await sleep(500);
  }
  console.log(text.replace(/\s+/g, " ").trim().slice(0, 800));

  if (process.argv.includes("--download")) {
    const clicked = await evaluate(
      webSocketUrl,
      `(() => {
        const button = [...document.querySelectorAll("button")].find((item) =>
          /Baixar modelo|Download model/.test(item.textContent ?? ""),
        );
        if (!button) return false;
        button.click();
        return true;
      })()`,
    );
    console.log("download clicked", clicked);

    let ready = false;
    for (let attempt = 0; attempt < 600; attempt += 1) {
      const current = await evaluate(
        webSocketUrl,
        "document.body.innerText",
      );
      if (
        /Descreva o que você quer criar|Describe what you want to create/.test(
          current,
        )
      ) {
        ready = true;
        break;
      }
      if (
        /Erro na configuração|Setup error/.test(current) &&
        /Baixar modelo|Download model/.test(current)
      ) {
        throw new Error(`Download failed: ${current.slice(-400)}`);
      }
      await sleep(1000);
    }

    console.log("download ready", ready);
    if (!ready) throw new Error("The model download did not finish.");
  }

  if (process.argv.includes("--generate")) {
    const prompt = "a green slime, pixel art, transparent background";
    const filled = await evaluate(
      webSocketUrl,
      `(() => {
        const textarea = document.querySelector("textarea");
        if (!textarea) return false;
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          "value",
        ).set;
        setter.call(textarea, ${JSON.stringify(prompt)});
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        return textarea.value;
      })()`,
    );
    console.log("prompt", filled);
    await sleep(300);

    const clicked = await evaluate(
      webSocketUrl,
      `(() => {
        const button = [...document.querySelectorAll("button")].find((item) =>
          /Gerar|Generate/.test(item.textContent ?? ""),
        );
        if (!button) return false;
        button.click();
        return true;
      })()`,
    );
    console.log("clicked", clicked);

    let imageUrl = "";
    for (let attempt = 0; attempt < 360; attempt += 1) {
      const state = JSON.parse(
        await evaluate(
          webSocketUrl,
          `(() => {
            const image = [...document.querySelectorAll("img")].find((item) =>
              item.src.startsWith("picme://"),
            );
            return JSON.stringify({
              image: image?.src ?? "",
              width: image?.naturalWidth ?? 0,
              complete: image?.complete ?? false,
              failed: /Falha na geração|Generation failed/.test(
                document.body.innerText,
              ),
              text: document.body.innerText.slice(-400),
            });
          })()`,
        ),
      );
      if (state.image && state.width > 0) {
        imageUrl = state.image;
        console.log("image width", state.width);
        break;
      }
      if (state.image && state.complete && !state.width) {
        throw new Error("The generated image failed to load.");
      }
      if (state.failed) {
        throw new Error(state.text);
      }
      await sleep(500);
    }

    if (!imageUrl) throw new Error("Generation did not produce an image.");
    console.log("image", imageUrl);
  }
} finally {
  if (process.platform === "win32" && child.pid) {
    try {
      execFileSync(
        "taskkill",
        ["/pid", String(child.pid), "/T", "/F"],
        { stdio: "ignore" },
      );
    } catch {
      // The process may have exited already.
    }
  } else {
    child.kill("SIGKILL");
  }
}
