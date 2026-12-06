import assert from "node:assert/strict";
import test from "node:test";
import { authorizeFirstPartyUserRequest } from "../netlify/functions/_tongs-handler";

test("Tongs Netlify bridge keeps the API credential server-side for user-authorized requests", async () => {
  const request = new Request("https://podcastersforge.com/tongs/workspaces/00000000-0000-4000-8000-000000000001/sparks", {
    headers: { "x-forge-user-authorization": "Bearer user-access-token" },
  });

  const authorized = authorizeFirstPartyUserRequest(request, "server-api-token");

  assert.equal(authorized.headers.get("authorization"), "Bearer server-api-token");
  assert.equal(authorized.headers.get("x-forge-user-authorization"), "Bearer user-access-token");
  assert.equal(await authorized.text(), "");
});

test("Tongs Netlify bridge does not inject a credential for missing or malformed user transport", () => {
  const anonymous = new Request("https://podcastersforge.com/tongs/workspaces/00000000-0000-4000-8000-000000000001/sparks");
  const malformed = new Request(anonymous, {
    headers: { "x-forge-user-authorization": "not a token" },
  });

  assert.equal(authorizeFirstPartyUserRequest(anonymous, "server-api-token").headers.get("authorization"), null);
  assert.equal(authorizeFirstPartyUserRequest(malformed, "server-api-token").headers.get("authorization"), null);
});

test("Tongs bridge normalizes raw/Bearer user tokens and rejects conflicting identities", () => {
  for (const header of ["x-forge-user-token", "x-forge-user-authorization"]) {
    for (const token of ["opaque-user-token", "Bearer opaque-user-token"]) {
      const request = new Request("https://forge.test/tongs/cradles", { headers: { [header]: token } });
      assert.equal(authorizeFirstPartyUserRequest(request, "server-token").headers.get("authorization"), "Bearer server-token");
    }
  }
  const conflict = new Request("https://forge.test/tongs/cradles", {
    headers: { "x-forge-user-token": "one-user", "x-forge-user-authorization": "Bearer another-user" },
  });
  assert.equal(authorizeFirstPartyUserRequest(conflict, "server-token").headers.get("authorization"), null);
});

test("Tongs Netlify bridge preserves explicit service authorization", () => {
  const request = new Request("https://podcastersforge.com/tongs/cradles", {
    headers: {
      authorization: "Bearer explicit-service-token",
      "x-forge-user-authorization": "Bearer user-access-token",
    },
  });

  const authorized = authorizeFirstPartyUserRequest(request, "server-api-token");
  assert.equal(authorized.headers.get("authorization"), "Bearer explicit-service-token");
});
