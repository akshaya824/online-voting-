const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_FILE = path.join(__dirname, "voting-data.json");

const defaultData = {
  election: {
    title: "Campus Representative Election",
    description: "Choose the student representative who will serve this year.",
    status: "open"
  },
  candidates: [
    { id: "c1", name: "Maya Patel", color: "#6366f1" },
    { id: "c2", name: "Noah Williams", color: "#ec4899" },
    { id: "c3", name: "Sofia Chen", color: "#14b8a6" }
  ],
  votes: {},
  voters: []
};

function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2));
    return structuredClone(defaultData);
  }
}

let data = readData();

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 100_000) {
        reject(new Error("Request too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function publicResults() {
  const counts = Object.fromEntries(data.candidates.map(candidate => [candidate.id, 0]));
  for (const candidateId of Object.values(data.votes)) {
    if (candidateId in counts) counts[candidateId]++;
  }

  return {
    election: data.election,
    candidates: data.candidates.map(candidate => ({
      ...candidate,
      votes: counts[candidate.id]
    })),
    totalVotes: Object.keys(data.votes).length
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/api/election") {
    return sendJson(res, 200, publicResults());
  }

  if (req.method === "POST" && url.pathname === "/api/vote") {
    try {
      const body = await readJson(req);
      const voterId = String(body.voterId || "").trim();
      const candidateId = String(body.candidateId || "").trim();

      if (!voterId) return sendJson(res, 400, { error: "Enter a voter ID." });
      if (data.election.status !== "open") {
        return sendJson(res, 409, { error: "The election is currently closed." });
      }
      if (!data.candidates.some(candidate => candidate.id === candidateId)) {
        return sendJson(res, 400, { error: "Choose a valid candidate." });
      }
      if (data.votes[voterId]) {
        return sendJson(res, 409, { error: "This voter ID has already voted." });
      }

      data.votes[voterId] = candidateId;
      if (!data.voters.includes(voterId)) data.voters.push(voterId);
      saveData();
      return sendJson(res, 201, { success: true, receipt: crypto.randomUUID(), ...publicResults() });
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/election/status") {
    try {
      const body = await readJson(req);
      if (!["open", "closed"].includes(body.status)) {
        return sendJson(res, 400, { error: "Status must be open or closed." });
      }
      data.election.status = body.status;
      saveData();
      return sendJson(res, 200, publicResults());
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/election/reset") {
    data = structuredClone(defaultData);
    saveData();
    return sendJson(res, 200, publicResults());
  }

  const relativePath = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  const filePath = path.normalize(path.join(PUBLIC_DIR, relativePath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not found");
    }
    const types = {
      ".html": "text/html",
      ".css": "text/css",
      ".js": "text/javascript",
      ".json": "application/json"
    };
    res.writeHead(200, { "Content-Type": types[path.extname(filePath)] || "application/octet-stream" });
    res.end(content);
  });
});

if (require.main === module) {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Online voting app running at http://localhost:${PORT}`);
  });
}

module.exports = { server, readData, publicResults };
