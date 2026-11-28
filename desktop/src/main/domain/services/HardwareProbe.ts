import { spawn } from "node:child_process";
import type { HardwareInfo } from "../../../shared/types";

type Device = { name: string; description: string };

function parseDevices(output: string): Device[] {
  const devices: Device[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^([^\t]+)\t(.+)$/);
    if (!match) continue;
    devices.push({
      name: match[1].trim(),
      description: match[2].trim(),
    });
  }
  return devices;
}

function run(serverPath: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(serverPath, ["--list-devices"], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let output = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error("Hardware probe timed out"));
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(output);
    });
  });
}

export class HardwareProbe {
  private readonly cache = new Map<string, HardwareInfo>();

  async probe(serverPath: string): Promise<HardwareInfo> {
    const cached = this.cache.get(serverPath);
    if (cached) return cached;

    const output = await run(serverPath, 20_000);
    const devices = parseDevices(output);
    const vulkan = devices.find((device) =>
      device.name.toLowerCase().startsWith("vulkan"),
    );
    const cpu = devices.find((device) => device.name.toLowerCase() === "cpu");

    if (!devices.length) {
      throw new Error("The inference engine did not report any devices.");
    }

    const info: HardwareInfo = {
      backend: vulkan ? "vulkan" : "cpu",
      devices,
      gpu: vulkan?.description,
      cpu: cpu?.description,
    };
    this.cache.set(serverPath, info);
    return info;
  }
}
