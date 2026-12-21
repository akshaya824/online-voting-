const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const { server } = require("../server");

test.before(() => {
  server.listen(0);
});

test.after(() => {
  fs.rmSync(path.join(__dirname, "..", "voting-data.json"), { force: true });
  server.close();
});

test("serves election results", async () => {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/election`);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.election.status, "open");
  assert.equal(payload.candidates.length, 3);
});

test("records one vote and rejects duplicate voter IDs", async () => {
  const address = server.address();

  const first = await fetch(`http://127.0.0.1:${address.port}/api/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voterId: "TEST-100", candidateId: "c1" })
  });
  assert.equal(first.status, 201);

  const duplicate = await fetch(`http://127.0.0.1:${address.port}/api/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voterId: "TEST-100", candidateId: "c2" })
  });
  assert.equal(duplicate.status, 409);
});
