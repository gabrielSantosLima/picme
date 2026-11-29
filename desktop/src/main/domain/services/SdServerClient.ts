import { SdHttpError } from "./errors";

export type SdJob = {
  id: string;
  status: string;
  progress?: {
    stage?: string;
    completed?: number | null;
    total?: number | null;
    elapsed_ms?: number;
  };
  preview?: { b64_json?: string } | null;
  result?: {
    seed?: number;
    images?: { index?: number; b64_json?: string }[];
  } | null;
  error?: { code?: string; message?: string } | null;
};

export class SdServerClient {
  constructor(
    private readonly options: {
      baseUrl: string;
      apiKey: string;
    },
  ) {}

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${this.options.apiKey}`,
      ...extra,
    };
  }

  private async request(
    path: string,
    init?: RequestInit,
  ): Promise<Response> {
    const response = await fetch(`${this.options.baseUrl}${path}`, {
      ...init,
      headers: this.headers(
        init?.headers as Record<string, string> | undefined,
      ),
    });
    if (!response.ok) {
      throw new SdHttpError(response.status, await response.text());
    }
    return response;
  }

  async capabilities(): Promise<unknown> {
    const response = await this.request("/sdcpp/v1/capabilities");
    return response.json();
  }

  async submit(body: unknown): Promise<{ id: string }> {
    const response = await this.request("/sdcpp/v1/img_gen", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await response.json()) as { id: string };
  }

  async submitDgl(source: string): Promise<{ id: string }> {
    const response = await this.request("/sdcpp/v1/dgl/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source }),
    });
    return (await response.json()) as { id: string };
  }

  async job(id: string): Promise<SdJob> {
    const response = await this.request(
      `/sdcpp/v1/jobs/${encodeURIComponent(id)}`,
    );
    return (await response.json()) as SdJob;
  }

  async cancel(id: string): Promise<void> {
    try {
      await this.request(
        `/sdcpp/v1/jobs/${encodeURIComponent(id)}/cancel`,
        { method: "POST" },
      );
    } catch (error) {
      if (error instanceof SdHttpError && [404, 410].includes(error.status)) {
        return;
      }
      throw error;
    }
  }
}
