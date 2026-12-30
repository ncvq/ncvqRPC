import test from "node:test";
import assert from "node:assert/strict";
import { initial, readPreset, uniqueTitle } from "../src/presets.ts";

test("JSON round trip preserves fields and gives a collision a fresh name", () => {
  const p = {
    title: "Coding",
    draft: {
      ...initial,
      large: "logo",
      timer: "countdown",
      buttons: [
        ["Code", "https://example.com"],
        ["", ""],
      ],
    },
  };
  assert.deepEqual(readPreset(JSON.stringify(p)), p);
  assert.equal(
    uniqueTitle(p.title, [p, { ...p, title: "Coding (2)" }]),
    "Coding (3)",
  );
});
test("malformed input cannot replace a draft", () => {
  for (const changes of [
    { buttons: [null, null] },
    { name: 1 },
    { kind: 1 },
    { size: -1 },
    { timer: "unknown" },
    { appId: "123" },
  ]) {
    assert.throws(() =>
      readPreset(
        JSON.stringify({ title: "Bad", draft: { ...initial, ...changes } }),
      ),
    );
  }
});

import { clock, payload, validate, source, https } from "../src/presets.ts";
test("old preset fields migrate, unsafe sources and embedded credentials are rejected", () => {
  const { appId, partyId, end, ...old } = initial;
  assert.deepEqual(
    readPreset(JSON.stringify({ title: "Legacy", draft: old })).draft,
    initial,
  );
  for (const value of [
    "file:///tmp/image",
    "javascript:alert(1)",
    "https://user:pass@example.org",
    "data:image/svg+xml;base64,abcd",
  ]) {
    assert.equal(source(value), false);
    assert.equal(https(value), false);
  }
  assert.ok(source("asset_key"));
  assert.ok(source("https://example.org/art.webp"));
});
test("draft validation gates local files, party size and invalid links", () => {
  const now = clock();
  const draft = { ...initial, appId: "123456789012345678" };
  assert.deepEqual(validate(draft, now), {});
  const errors = validate(
    {
      ...draft,
      large: "data:image/png;base64,YQ==",
      size: 5,
      capacity: 2,
      buttons: [
        ["One", "http://example.org"],
        ["", ""],
      ],
    },
    now,
  );
  assert.deepEqual(Object.keys(errors), ["large", "url0", "size"]);
});
test("updates reuse absolute timer boundaries", () => {
  const now = clock();
  const draft = { ...initial, timer: "countdown", minutes: 15 };
  assert.equal(payload(draft, now).endSeconds, now + 900);
  assert.equal(
    payload({ ...draft, name: "Changed" }, now).endSeconds,
    now + 900,
  );
  assert.equal(
    payload({ ...initial, timer: "continue" }, now - 30).seconds,
    now - 30,
  );
  const range = {
    ...initial,
    timer: "range",
    start: new Date((now - 60) * 1000).toISOString(),
    end: new Date((now + 60) * 1000).toISOString(),
  };
  assert.equal(payload(range, now).endSeconds, now + 60);
  assert.equal(payload(range, now).seconds, now - 60);
});

import { detectedDraft } from "../src/presets.ts";
test("automatic activities use global links, the process start and no sample text", () => {
  const since = clock() - 120;
  const buttons = [
    ["GitHub", "https://github.com/ncvq"],
    ["", ""],
  ];
  const hit = {
    name: "Game",
    kind: 0,
    large: "",
    details: "",
    state: "",
    since,
  };
  const draft = detectedDraft(hit, "1587754902665297922", buttons);
  assert.deepEqual(validate(draft, since), {});
  assert.equal(payload(draft, since).seconds, since);
  assert.deepEqual(draft.buttons, buttons);
  assert.equal(draft.details, "");
  const music = detectedDraft(
    { ...hit, since: 0, kind: 2, details: "Track" },
    draft.appId,
    buttons,
  );
  assert.equal(payload(music, 0).timer, "off");
  assert.equal(music.details, "Track");
  assert.deepEqual(validate(music, 0), {});
});
