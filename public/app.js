let selectedCandidate = null;

async function getElection() {
  const response = await fetch("/api/election");
  if (!response.ok) throw new Error("Could not load the election.");
  return response.json();
}

function initials(name) {
  return name.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase();
}

function render(data) {
  document.getElementById("electionTitle").textContent = data.election.title;
  document.getElementById("electionDescription").textContent = data.election.description;

  const badge = document.getElementById("statusBadge");
  const isOpen = data.election.status === "open";
  badge.textContent = isOpen ? "Voting open" : "Voting closed";
  badge.classList.toggle("closed", !isOpen);
  document.getElementById("submitVote").disabled = !isOpen;

  document.getElementById("totalVotes").textContent =
    `${data.totalVotes} ${data.totalVotes === 1 ? "vote" : "votes"}`;

  const candidateList = document.getElementById("candidateList");
  candidateList.replaceChildren();
  data.candidates.forEach(candidate => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "candidate";
    button.dataset.candidateId = candidate.id;
    button.setAttribute("aria-pressed", String(selectedCandidate === candidate.id));
    if (selectedCandidate === candidate.id) button.classList.add("selected");
    button.innerHTML = `
      <span class="avatar" style="background:${candidate.color}">${initials(candidate.name)}</span>
      <span class="candidate-name">${candidate.name}</span>
      <span class="radio" aria-hidden="true"></span>
    `;
    button.addEventListener("click", () => {
      selectedCandidate = candidate.id;
      document.querySelectorAll(".candidate").forEach(item => {
        item.classList.toggle("selected", item.dataset.candidateId === candidate.id);
        item.setAttribute("aria-pressed", String(item.dataset.candidateId === candidate.id));
      });
    });
    candidateList.appendChild(button);
  });

  const results = document.getElementById("results");
  results.replaceChildren();
  data.candidates.forEach(candidate => {
    const percentage = data.totalVotes ? Math.round((candidate.votes / data.totalVotes) * 100) : 0;
    const row = document.createElement("div");
    row.className = "result-row";
    row.innerHTML = `
      <div class="result-label">
        <span>${candidate.name}</span>
        <span>${candidate.votes} · ${percentage}%</span>
      </div>
      <div class="track" aria-label="${candidate.name}: ${percentage} percent">
        <div class="fill" style="width:${percentage}%;background:${candidate.color}"></div>
      </div>
    `;
    results.appendChild(row);
  });
}

async function load() {
  try {
    render(await getElection());
  } catch (error) {
    document.getElementById("message").textContent = error.message;
  }
}

document.getElementById("submitVote").addEventListener("click", async () => {
  const message = document.getElementById("message");
  const voterId = document.getElementById("voterId").value.trim();
  message.className = "message";
  message.textContent = "";

  if (!selectedCandidate) {
    message.className = "message error";
    message.textContent = "Please select a candidate.";
    return;
  }
  if (!voterId) {
    message.className = "message error";
    message.textContent = "Please enter a voter ID.";
    return;
  }

  const button = document.getElementById("submitVote");
  button.disabled = true;
  try {
    const response = await fetch("/api/vote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voterId, candidateId: selectedCandidate })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error);

    render(payload);
    document.getElementById("voterId").value = "";
    selectedCandidate = null;
    message.className = "message success";
    message.textContent = "Your vote was recorded successfully.";
  } catch (error) {
    message.className = "message error";
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

load();
