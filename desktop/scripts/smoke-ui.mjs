#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const errorMode = process.argv.includes("--error");
const cancelMode = process.argv.includes("--cancel");
const fake =
  process.argv.includes("--fake") || errorMode || cancelMode;
const packaged = process.argv.includes("--packaged");
const slow = process.argv.includes("--slow") || cancelMode;
const failOnce = process.argv.includes("--fail-once") || errorMode;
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
      ...(slow ? { PICME_FAKE_SLOW: "1" } : {}),
      ...(failOnce ? { PICME_FAKE_FAIL_ONCE: "1" } : {}),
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

async function fillPrompt(webSocketUrl, prompt) {
  return evaluate(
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
}

async function clickText(webSocketUrl, pattern) {
  return evaluate(
    webSocketUrl,
    `(() => {
      const button = [...document.querySelectorAll("button")].find((item) =>
        new RegExp(${JSON.stringify(pattern.source)}, "i").test(
          item.textContent ?? "",
        ),
      );
      if (!button) return false;
      button.click();
      return true;
    })()`,
  );
}

async function waitForText(webSocketUrl, pattern, label, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await evaluate(webSocketUrl, "document.body.innerText");
    if (pattern.test(text)) return text;
    await sleep(500);
  }
  throw new Error(`${label} did not appear.`);
}

async function waitForImage(
  webSocketUrl,
  exclude = "",
  timeoutMs = 180_000,
) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = JSON.parse(
      await evaluate(
        webSocketUrl,
        `(() => {
          const image = [...document.querySelectorAll("main img")].find(
            (item) =>
              item.src.startsWith("picme://") &&
              item.src !== ${JSON.stringify(exclude)},
          );
          return JSON.stringify({
            image: image?.src ?? "",
            width: image?.naturalWidth ?? 0,
            failed: /Falha na geração|Generation failed/.test(
              document.body.innerText,
            ),
          });
        })()`,
      ),
    );
    if (state.image && state.width > 0) return state.image;
    if (state.failed) throw new Error("Generation failed.");
    await sleep(500);
  }
  throw new Error("The image did not appear.");
}

async function startNewChat(webSocketUrl) {
  const clicked = await clickText(webSocketUrl, /Novo chat|New chat/);
  await sleep(500);
  return clicked;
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

  if (process.argv.includes("--pixel")) {
    await startNewChat(webSocketUrl);
    const chip = await clickText(webSocketUrl, /^(Personagem|Character)$/);
    await fillPrompt(webSocketUrl, "a green slime, pixel art");
    await clickText(webSocketUrl, /Gerar|Generate/);

    const deadline = Date.now() + 300_000;
    let frames = 0;
    let strip = false;
    while (Date.now() < deadline) {
      frames = await evaluate(
        webSocketUrl,
        `document.querySelectorAll("main img[src^='picme://']").length`,
      );
      const text = await evaluate(webSocketUrl, "document.body.innerText");
      strip = /frames/i.test(text);
      if (frames >= 2 && strip) break;
      await sleep(1000);
    }
    console.log("pixel chip", chip, "frames", frames, "strip", strip);
    const actions = await evaluate(
      webSocketUrl,
      "document.body.innerText",
    );
    const exports = {
      sheet: /sprite sheet|folha de sprites/i.test(actions),
      gif: /\bgif\b/i.test(actions),
      zip: /\bzip\b/i.test(actions),
    };
    console.log("export actions", exports);
    await sleep(1200);
    if (!chip || frames < 2 || !strip) {
      throw new Error("Pixel asset generation did not render frames.");
    }
    if (!exports.sheet || !exports.gif || !exports.zip) {
      throw new Error("Pixel export actions did not render.");
    }

    const exportDir = process.env.PICME_EXPORT_DIR;
    if (exportDir) {
      for (const label of [
        /Sprite sheet|Folha de sprites/i,
        /\bGIF\b/,
        /\bZIP\b/,
      ]) {
        const clicked = await clickText(webSocketUrl, label);
        console.log("export click", label.source, clicked);
        await sleep(1500);
      }
      const files = readdirSync(exportDir);
      console.log("export files", files);
      if (
        !files.some((name) => name.endsWith(".png")) ||
        !files.some((name) => name.endsWith(".gif")) ||
        !files.some((name) => name.endsWith(".zip"))
      ) {
        throw new Error("Export files were not written.");
      }
    }
  }

  const assetArg = process.argv
    .find((arg) => arg.startsWith("--asset="))
    ?.split("=")[1];
  if (assetArg) {
    const labels = {
      character: ["Personagem", "Character"],
      creature: ["Criatura", "Creature"],
      item: ["Item"],
      effect: ["Efeito", "Effect"],
      scene: ["Cenário", "Scene"],
      tile: ["Tile"],
      ui: ["UI"],
    };
    const names = labels[assetArg] ?? [assetArg];
    await startNewChat(webSocketUrl);
    let chip = false;
    for (const name of names) {
      chip = await clickText(
        webSocketUrl,
        new RegExp(`^${name}$`, "i"),
      );
      if (chip) break;
    }
    await fillPrompt(webSocketUrl, `a pixel art ${assetArg}`);
    await clickText(webSocketUrl, /Gerar|Generate/);

    const deadline = Date.now() + 300_000;
    let images = 0;
    while (Date.now() < deadline) {
      images = await evaluate(
        webSocketUrl,
        `document.querySelectorAll("main img[src^='picme://']").length`,
      );
      if (images >= 1) break;
      await sleep(1000);
    }
    console.log("asset", assetArg, "chip", chip, "images", images);
    await sleep(1200);
    if (!chip || images < 1) {
      throw new Error(`Asset ${assetArg} did not render.`);
    }
  }

  if (process.argv.includes("--sessions")) {
    await startNewChat(webSocketUrl);
    await fillPrompt(webSocketUrl, "a green slime, pixel art");
    await clickText(webSocketUrl, /Gerar|Generate/);
    const firstImage = await waitForImage(webSocketUrl);
    await sleep(500);
    const firstTitle = await evaluate(
      webSocketUrl,
      'document.querySelector("header .truncate")?.textContent ?? ""',
    );
    console.log("session one", firstTitle, firstImage);
    if (!/a green slime/i.test(firstTitle)) {
      throw new Error("The first session title did not update.");
    }

    const created = await startNewChat(webSocketUrl);
    await fillPrompt(webSocketUrl, "a second slime, pixel art");
    await clickText(webSocketUrl, /Gerar|Generate/);
    const secondImage = await waitForImage(webSocketUrl);
    await sleep(500);
    const secondTitle = await evaluate(
      webSocketUrl,
      'document.querySelector("header .truncate")?.textContent ?? ""',
    );
    console.log("session two", created, secondTitle, secondImage);
    if (!/a second slime/i.test(secondTitle)) {
      throw new Error("The second session title did not update.");
    }

    const switched = await clickText(
      webSocketUrl,
      /a green slime, pixel art/,
    );
    await sleep(700);
    const restoredTitle = await evaluate(
      webSocketUrl,
      'document.querySelector("header .truncate")?.textContent ?? ""',
    );
    console.log("session switched", switched, restoredTitle);
    if (!/a green slime/i.test(restoredTitle)) {
      throw new Error("Session switching did not restore the first session.");
    }
  }

  if (process.argv.includes("--settings")) {
    const opened = await evaluate(
      webSocketUrl,
      `(() => {
        const button = [...document.querySelectorAll("button")].find((item) =>
          /configurações|settings/i.test(
            item.getAttribute("aria-label") ?? "",
          ),
        );
        if (!button) return false;
        button.click();
        return true;
      })()`,
    );
    await sleep(400);
    const panelText = await evaluate(webSocketUrl, "document.body.innerText");
    const diagnostics = /diagnósticos|diagnostics/i.test(panelText);
    const logs = /abrir pasta de logs|open logs folder/i.test(panelText);
    const updates = /atualizações|updates/i.test(panelText);
    console.log(
      "settings opened",
      opened,
      "diagnostics",
      diagnostics,
      "logs",
      logs,
      "updates",
      updates,
    );
    if (!opened || !diagnostics || !logs || !updates) {
      throw new Error("Settings diagnostics did not render.");
    }

    const copy = await clickText(
      webSocketUrl,
      /Copiar diagnósticos|Copy diagnostics/i,
    );
    await sleep(400);
    const copied = /Copiado|Copied/.test(
      await evaluate(webSocketUrl, "document.body.innerText"),
    );
    console.log("diagnostics copy", copy, copied);
    if (!copy || !copied) {
      throw new Error("Diagnostics copy did not run.");
    }

    await evaluate(
      webSocketUrl,
      `(() => {
        window.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape" }),
        );
        return true;
      })()`,
    );
  }

  if (process.argv.includes("--options")) {
    const opened = await evaluate(
      webSocketUrl,
      `(() => {
        const chip = [...document.querySelectorAll("button")].find((item) =>
          /512×512|512 × 512/.test(item.textContent ?? ""),
        );
        if (!chip) return false;
        chip.click();
        return true;
      })()`,
    );
    await sleep(500);
    const panelText = await evaluate(webSocketUrl, "document.body.innerText");
    const visible =
      /configurações de geração|generation settings/i.test(panelText);
    console.log("options opened", opened);
    console.log("options visible", visible);
    if (!visible) {
      throw new Error("The generation options panel did not open.");
    }

    const changed = await evaluate(
      webSocketUrl,
      `(() => {
        const setNative = (element, value) => {
          const setter = Object.getOwnPropertyDescriptor(
            element.constructor.prototype,
            "value",
          ).set;
          setter.call(element, value);
          element.dispatchEvent(new Event("input", { bubbles: true }));
          element.dispatchEvent(new Event("change", { bubbles: true }));
        };
        const ranges = [...document.querySelectorAll('input[type="range"]')];
        const numbers = [...document.querySelectorAll('input[type="number"]')];
        if (ranges[0]) setNative(ranges[0], "8");
        if (numbers[0]) setNative(numbers[0], "1234");
        return JSON.stringify({
          steps: ranges[0]?.value ?? "",
          seed: numbers[0]?.value ?? "",
        });
      })()`,
    );
    console.log("options changed", changed);

    await clickText(webSocketUrl, /Fechar|Close/);
  }

  if (errorMode) {
    await startNewChat(webSocketUrl);
    await fillPrompt(webSocketUrl, "[fail] a green slime");
    await clickText(webSocketUrl, /Gerar|Generate/);
    await waitForText(
      webSocketUrl,
      /Tentar de novo|Try again/,
      "Error card",
      30_000,
    );
    const retried = await clickText(
      webSocketUrl,
      /Tentar de novo|Try again/,
    );
    console.log("error retry clicked", retried);
    if (!retried) {
      throw new Error("The retry button was not found.");
    }
    const image = await waitForImage(webSocketUrl);
    console.log("error retry image", image);
  }

  if (cancelMode) {
    await startNewChat(webSocketUrl);
    await fillPrompt(webSocketUrl, "a green slime");
    await clickText(webSocketUrl, /Gerar|Generate/);
    await waitForText(
      webSocketUrl,
      /Gerando|Generating/,
      "Generation start",
      15_000,
    );
    await sleep(800);
    const stopped = await clickText(webSocketUrl, /Parar|Stop/);
    console.log("stop clicked", stopped);
    if (!stopped) {
      throw new Error("The stop button was not found.");
    }
    await waitForText(
      webSocketUrl,
      /Geração cancelada|Generation cancelled/,
      "Cancel message",
      30_000,
    );
    const retried = await clickText(
      webSocketUrl,
      /Tentar de novo|Try again/,
    );
    console.log("cancel retry clicked", retried);
    if (!retried) {
      throw new Error("The retry button was not found after cancel.");
    }
    const image = await waitForImage(webSocketUrl);
    console.log("cancel retry image", image);
  }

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
    await startNewChat(webSocketUrl);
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
    let sawPreview = false;
    for (let attempt = 0; attempt < 360; attempt += 1) {
      const state = JSON.parse(
        await evaluate(
          webSocketUrl,
          `(() => {
            const image = [...document.querySelectorAll("main img")].find((item) =>
              item.src.startsWith("picme://"),
            );
            return JSON.stringify({
              image: image?.src ?? "",
              width: image?.naturalWidth ?? 0,
              complete: image?.complete ?? false,
              preview: Boolean(
                document.querySelector('main img[src^="data:image/png"]'),
              ),
              failed: /Falha na geração|Generation failed/.test(
                document.body.innerText,
              ),
              text: document.body.innerText.slice(-400),
            });
          })()`,
        ),
      );
      if (state.preview) sawPreview = true;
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

    console.log("preview seen", sawPreview);
    if (!imageUrl) throw new Error("Generation did not produce an image.");
    console.log("image", imageUrl);

    if (process.argv.includes("--options")) {
      const body = await evaluate(webSocketUrl, "document.body.innerText");
      const applied =
        /8 steps/i.test(body) && /seed 1234/i.test(body);
      console.log("options applied", applied);
      if (!applied) {
        throw new Error("The generation options were not applied.");
      }
    }

    if (process.argv.includes("--result")) {
      const body = await evaluate(webSocketUrl, "document.body.innerText");
      const actions = {
        download: /Baixar PNG|Download PNG/i.test(body),
        regenerate: /Gerar de novo|Regenerate/i.test(body),
        copy: /Copiar seed|Copy seed/i.test(body),
        reveal: /Mostrar na pasta|Show in folder/i.test(body),
      };
      console.log("result actions", JSON.stringify(actions));
      if (!Object.values(actions).every(Boolean)) {
        throw new Error("One or more result actions are missing.");
      }

      const copiedClick = await clickText(
        webSocketUrl,
        /Copiar seed|Copy seed/,
      );
      await waitForText(webSocketUrl, /Copiado|Copied/, "Copied label", 5000);
      console.log("copy clicked", copiedClick);

      const regeneratedClick = await clickText(
        webSocketUrl,
        /Gerar de novo|Regenerate/,
      );
      const nextImage = await waitForImage(webSocketUrl, imageUrl);
      console.log("regenerated", regeneratedClick, nextImage);
    }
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
