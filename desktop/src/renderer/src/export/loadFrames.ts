import type { GeneratedImage } from "@shared/types";
import type { RgbaImage } from "../../../shared/pixelart/postprocess";

export async function loadFrame(
  image: GeneratedImage,
): Promise<RgbaImage> {
  const bytes = await window.picme.readImage({
    sessionId: image.sessionId,
    imageId: image.id,
  });
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: "image/png" });
  const bitmap = await createImageBitmap(blob);

  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create a canvas context.");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const data = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  );

  return {
    width: canvas.width,
    height: canvas.height,
    data: new Uint8ClampedArray(data.data),
  };
}

export async function loadFrames(
  images: GeneratedImage[],
): Promise<RgbaImage[]> {
  return Promise.all(images.map(loadFrame));
}

export async function encodePngCanvas(
  image: RgbaImage,
): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create a canvas context.");
  const data = new ImageData(
    new Uint8ClampedArray(image.data),
    image.width,
    image.height,
  );
  context.putImageData(data, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Could not encode the PNG.");
  return new Uint8Array(await blob.arrayBuffer());
}
