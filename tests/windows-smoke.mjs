// Run on a disposable Windows CI runner without Discord or a user profile.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

function frame(op, data) {
  const body = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8);
  head.writeUInt32LE(op);
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

const server = createServer();
server.listen(String.raw`\\.\pipe\discord-ipc-0`);
await once(server, "listening");
const connected = once(server, "connection");
const app = spawn("src-tauri/target/release/ncvqrpc.exe", [], {
  stdio: "inherit",
});
let pipe;
const timer = setTimeout(() => {
  app.kill();
  throw Error("Timed out waiting for the packaged application");
}, 60000);

async function check() {
  [pipe] = await connected;
  let buffer = Buffer.alloc(0);
  let ready = false;
  for await (const chunk of pipe) {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 8) {
      const length = buffer.readUInt32LE(4);
      if (buffer.length < length + 8) break;
      const op = buffer.readUInt32LE();
      const data = JSON.parse(buffer.subarray(8, length + 8));
      buffer = buffer.subarray(length + 8);
      if (!ready) {
        assert.equal(op, 0);
        assert.match(data.client_id, /^\d{17,20}$/);
        pipe.write(frame(1, { evt: "READY" }));
        ready = true;
        await delay(250);
        pipe.write(frame(3, { ping: 1 }));
      } else {
        assert.equal(op, 4);
        assert.deepEqual(data, { ping: 1 });
        console.log(
          "Packaged app connected and answered the Discord RPC ping.",
        );
        return;
      }
    }
  }
  throw Error("Discord pipe closed before pong");
}
try {
  await Promise.race([
    check(),
    once(app, "exit").then(([code]) => {
      throw Error("Unexpected exit " + code);
    }),
  ]);
} finally {
  clearTimeout(timer);
  pipe?.destroy();
  server.close();
  app.kill();
}
