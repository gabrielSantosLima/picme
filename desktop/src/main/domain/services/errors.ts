export class CancelledError extends Error {
  constructor() {
    super("Generation cancelled.");
    this.name = "CancelledError";
  }
}

export class BinaryMissingError extends Error {
  constructor() {
    super(
      "The sd.cpp binary is missing. Run `npm run fetch:bin` in development or reinstall the app.",
    );
    this.name = "BinaryMissingError";
  }
}

export class SdHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`sd-server HTTP ${status}: ${body}`);
    this.name = "SdHttpError";
  }
}
