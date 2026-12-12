/**
 * End-to-end smoke test against a running RoleCall server.
 *
 *   node scripts/smoke.mjs
 *   BASE_URL=https://your-deployment.vercel.app node scripts/smoke.mjs
 */

const BASE_URL = (process.env.BASE_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT: ${message}`);
}

async function request(
  path,
  { method = "GET", body, token, headers: extraHeaders } = {},
) {
  const headers = { Accept: "application/json", ...extraHeaders };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["x-rolecall-token"] = token;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  const payload =
    response.status === 204 ? null : await response.json().catch(() => null);
  return { status: response.status, body: payload };
}

async function waitForServer() {
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const response = await fetch(BASE_URL, { cache: "no-store" });
      if (response.ok) return;
    } catch {
      // Keep waiting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Server did not start at ${BASE_URL}`);
}

async function main() {
  await waitForServer();
  console.log(`Smoke testing ${BASE_URL}`);

  const roles = [
    { name: "Presentation", emoji: "🎤", description: "Lead the class" },
    { name: "Video", emoji: "🎬", description: "Edit the final cut" },
    { name: "Research", emoji: "🔎", description: "Find the sources" },
  ];

  const created = await request("/api/rooms", {
    method: "POST",
    body: {
      title: "Smoke Test Project",
      hostName: "Alice",
      memberCount: 3,
      roles,
    },
  });
  assert(created.status === 201, `create status ${created.status}`);
  assert(/^[0-9A-HJKMNP-TV-Z]{8}$/.test(created.body.code), "room code shape");
  assert(created.body.token.length > 20, "host token returned");
  assert(created.body.room.you.isHost === true, "host is a member");
  assert(created.body.room.progress.submitted === 0, "starts at zero picks");

  const code = created.body.code;
  const hostToken = created.body.token;
  const roleIds = created.body.room.roles.map((role) => role.id);

  const bob = await request(`/api/rooms/${code}/join`, {
    method: "POST",
    body: { name: "Bob" },
  });
  assert(bob.status === 201, `bob join ${bob.status}`);

  const duplicate = await request(`/api/rooms/${code}/join`, {
    method: "POST",
    body: { name: "bob" },
  });
  assert(duplicate.status === 409, "duplicate name rejected");
  assert(duplicate.body.error.code === "NAME_TAKEN", "NAME_TAKEN code");

  const carol = await request(`/api/rooms/${code}/join`, {
    method: "POST",
    body: { name: "Carol" },
  });
  assert(carol.status === 201, `carol join ${carol.status}`);

  const full = await request(`/api/rooms/${code}/join`, {
    method: "POST",
    body: { name: "Dave" },
  });
  assert(full.status === 409 && full.body.error.code === "ROOM_FULL", "room full");

  const hostPicks = [roleIds[0], roleIds[1], roleIds[2]];
  const submitted = await request(`/api/rooms/${code}/me/preferences`, {
    method: "PUT",
    token: hostToken,
    body: { roleIds: hostPicks },
  });
  assert(submitted.status === 200, `submit ${submitted.status}`);
  assert(
    JSON.stringify(submitted.body.you.rankedRoleIds) === JSON.stringify(hostPicks),
    "own picks returned",
  );
  assert(submitted.body.room.status === "collecting", "still collecting");

  const hidden = await request(`/api/rooms/${code}`, { token: bob.body.token });
  assert(hidden.status === 200, "state read");
  assert(hidden.body.progress.submitted === 1, "one pick recorded");
  assert(hidden.body.you.rankedRoleIds.length === 0, "bob has no picks");
  assert(hidden.body.results === null, "no results before reveal");
  const leaked = JSON.stringify(hidden.body.members);
  assert(!leaked.includes("rankedRoleIds"), "member payload has no picks");

  const bobSubmit = await request(`/api/rooms/${code}/me/preferences`, {
    method: "PUT",
    token: bob.body.token,
    body: { roleIds: [roleIds[0], roleIds[2], roleIds[1]] },
  });
  assert(bobSubmit.status === 200, "bob submits");
  assert(bobSubmit.body.room.status === "collecting", "two of three picked");

  const revealed = await request(`/api/rooms/${code}/me/preferences`, {
    method: "PUT",
    token: carol.body.token,
    body: { roleIds: [roleIds[2], roleIds[0], roleIds[1]] },
  });
  assert(revealed.status === 200, "carol submits");
  assert(revealed.body.room.status === "revealed", "auto reveal fired");
  assert(revealed.body.results.length === 3, "three results");
  assert(/^[0-9a-f]{32}$/.test(revealed.body.room.seed), "seed stored");
  assert(revealed.body.room.algorithmVersion === "1.0", "algorithm version");

  const publicView = await request(`/api/rooms/${code}`);
  assert(publicView.body.results.length === 3, "results are public");
  assert(publicView.body.you === null, "guest has no seat");

  const lateEdit = await request(`/api/rooms/${code}/me/preferences`, {
    method: "PUT",
    token: hostToken,
    body: { roleIds: hostPicks },
  });
  assert(
    lateEdit.status === 409 && lateEdit.body.error.code === "ROOM_CLOSED",
    "edits locked after reveal",
  );

  const wrongDelete = await request(`/api/rooms/${code}`, {
    method: "DELETE",
    token: "wrong-token",
  });
  assert(wrongDelete.status === 401, "delete requires host token");

  const deleted = await request(`/api/rooms/${code}`, {
    method: "DELETE",
    token: hostToken,
  });
  assert(deleted.status === 204, `delete ${deleted.status}`);

  const gone = await request(`/api/rooms/${code}`);
  assert(gone.status === 404, "deleted room is gone");

  // Force reveal path.
  const second = await request("/api/rooms", {
    method: "POST",
    body: {
      title: "Force Reveal Test",
      hostName: "Host",
      memberCount: 2,
      roles: [
        { name: "A", emoji: "", description: "" },
        { name: "B", emoji: "", description: "" },
      ],
    },
  });
  assert(second.status === 201, "second room created");

  const tooEarly = await request(`/api/rooms/${second.body.code}/reveal`, {
    method: "POST",
    token: second.body.token,
  });
  assert(
    tooEarly.status === 409 && tooEarly.body.error.code === "ROOM_NOT_FULL",
    "force reveal blocked with an empty seat",
  );

  const secondBob = await request(`/api/rooms/${second.body.code}/join`, {
    method: "POST",
    body: { name: "Bob" },
  });
  assert(secondBob.status === 201, "second room bob joins");

  const forced = await request(`/api/rooms/${second.body.code}/reveal`, {
    method: "POST",
    token: second.body.token,
  });
  assert(forced.status === 200, `force reveal ${forced.status}`);
  assert(forced.body.room.status === "revealed", "force reveal status");
  const bobResult = forced.body.results.find(
    (result) => result.memberId === secondBob.body.memberId,
  );
  assert(bobResult.method === "fallback", "missing picks become fallback");

  await request(`/api/rooms/${second.body.code}`, {
    method: "DELETE",
    token: second.body.token,
  });

  // Cleanup endpoint refuses a bad secret and accepts the configured one.
  if (process.env.CRON_SECRET) {
    const badCron = await request("/api/cron/cleanup", {
      headers: { Authorization: "Bearer wrong-secret" },
    });
    assert(badCron.status === 401, "cron rejects a bad secret");

    const cron = await request("/api/cron/cleanup", {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    });
    assert(cron.status === 200, `cron ${cron.status}`);
    assert(typeof cron.body.deleted === "number", "cron reports deletions");
  }

  console.log("Smoke test passed: create → join → hide → auto-reveal → delete.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
