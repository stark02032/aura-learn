// Loaded only by the isolated test server. No requests leave this process.
import { generateKeyPair, exportJWK, SignJWT } from "jose";
const { privateKey, publicKey } = await generateKeyPair("ES256");
const jwk = await exportJWK(publicKey);
const issuer = "https://auth.openai.com";
globalThis.fetch = async (url, init = {}) => {
  const path = new URL(url).pathname;
  if (path === "/.well-known/jwks.json") return Response.json({ keys: [jwk] });
  if (path === "/api/accounts/oauth/token") {
    const id = init.body.get("client_id");
    const nonce = init.body.get("code");
    const token = await new SignJWT({ nonce })
      .setProtectedHeader({ alg: "ES256" })
      .setIssuer(issuer)
      .setAudience(id)
      .setSubject(id)
      .setExpirationTime("5m")
      .sign(privateKey);
    return Response.json({
      access_token: "private-" + id,
      id_token: token,
      scope: "chatgpt.tokens.use.direct",
    });
  }
  if (path === "/v1/models") {
    const slug = init.headers.Authorization.split("private-")[1];
    return Response.json({
      models: [{ slug, display_name: slug, visibility: "list" }],
    });
  }
  throw Error("Unexpected request in test server");
};
