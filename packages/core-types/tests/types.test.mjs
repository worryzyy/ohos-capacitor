import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OHOS_DEVICE_TYPES, validateDeviceTypes } from "../dist/index.js";

test("default device types include phone, tablet, and 2in1", () => {
  assert.deepEqual([...DEFAULT_OHOS_DEVICE_TYPES], ["phone", "tablet", "2in1"]);
  assert.equal(validateDeviceTypes(DEFAULT_OHOS_DEVICE_TYPES).ok, true);
});

test("rejects invalid foldable deviceType per OpenHarmony One-Multi rules", () => {
  const res = validateDeviceTypes(["phone", "foldable"]);
  assert.equal(res.ok, false);
  assert.match(res.errors[0], /foldable/);
});

test("rejects empty and duplicate deviceTypes", () => {
  assert.equal(validateDeviceTypes([]).ok, false);
  assert.equal(validateDeviceTypes(["phone", "phone"]).ok, false);
});
