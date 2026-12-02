import { describe, expect, it } from "vitest";
import {
  OPENPOSE_COLORS,
  renderOpenPoseWalk,
  renderWalkPoses,
} from "./poses";

describe("renderWalkPoses", () => {
  it("renders the requested frame count at the requested size", () => {
    const poses = renderWalkPoses(64, 8);
    expect(poses).toHaveLength(8);
    for (const pose of poses) {
      expect(pose.width).toBe(64);
      expect(pose.height).toBe(64);
      expect(pose.data[3]).toBe(255);
    }
  });

  it("paints the skeleton over a black background", () => {
    const [pose] = renderWalkPoses(128, 1);
    const colors = new Set<number>();
    for (let i = 0; i < pose.data.length; i += 4) {
      colors.add(
        (pose.data[i] << 16) | (pose.data[i + 1] << 8) | pose.data[i + 2],
      );
    }
    expect(colors.has(0)).toBe(true);
    expect(colors.size).toBeGreaterThan(4);
  });

  it("animates the limbs across frames", () => {
    const poses = renderWalkPoses(64, 8);
    expect(poses[0].data).not.toEqual(poses[2].data);
  });

  it("is deterministic", () => {
    const first = renderWalkPoses(32, 4);
    const second = renderWalkPoses(32, 4);
    for (let index = 0; index < first.length; index += 1) {
      expect(first[index].data).toEqual(second[index].data);
    }
  });
});

describe("renderOpenPoseWalk", () => {
  it("renders the COCO-18 walk at the requested size and count", () => {
    const poses = renderOpenPoseWalk(128, 8);
    expect(poses).toHaveLength(8);
    for (const pose of poses) {
      expect(pose.width).toBe(128);
      expect(pose.height).toBe(128);
      expect(pose.data[3]).toBe(255);
    }
  });

  it("uses the canonical OpenPose limb colors", () => {
    const [pose] = renderOpenPoseWalk(512, 1);
    const colors = new Set<number>();
    for (let i = 0; i < pose.data.length; i += 4) {
      colors.add(
        (pose.data[i] << 16) | (pose.data[i + 1] << 8) | pose.data[i + 2],
      );
    }
    expect(colors.has(0)).toBe(true);
    const present = OPENPOSE_COLORS.filter((color) =>
      colors.has((color[0] << 16) | (color[1] << 8) | color[2]),
    );
    expect(present.length).toBeGreaterThanOrEqual(6);
  });

  it("moves the limbs across frames", () => {
    const poses = renderOpenPoseWalk(128, 8);
    expect(poses[0].data).not.toEqual(poses[2].data);
  });

  it("is deterministic", () => {
    const first = renderOpenPoseWalk(64, 4);
    const second = renderOpenPoseWalk(64, 4);
    for (let index = 0; index < first.length; index += 1) {
      expect(first[index].data).toEqual(second[index].data);
    }
  });
});
