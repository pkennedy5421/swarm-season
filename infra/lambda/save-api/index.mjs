// Player save API behind an API Gateway HTTP API with a Cognito JWT authorizer.
//   GET    /save     -> { exists, save?, rev, updatedAt?, deviceId?, summary?, profile }
//   PUT    /save     { save, baseRev, deviceId, summary } -> { rev, updatedAt } | 409 { conflict: true, current }
//   PUT    /profile  { displayName } -> { profile }
//   DELETE /account  -> 204 (deletes the save item, then the Cognito user)
// Only the AWS SDK that ships with the Lambda Node.js runtime is used, so there is nothing to bundle.
import { DynamoDBClient, ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { CognitoIdentityProviderClient, AdminDeleteUserCommand, UserNotFoundException } from "@aws-sdk/client-cognito-identity-provider";

const TABLE = process.env.TABLE_NAME;
const USER_POOL_ID = process.env.USER_POOL_ID;
/** DynamoDB items are capped at 400 KB; a fully equipped save is about 11 KB. */
const MAX_SAVE_CHARS = 300_000;
const MAX_NAME = 24;

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const cognito = new CognitoIdentityProviderClient({});

const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGINS ?? "").split(",").filter(Boolean));

function cors(event) {
  const origin = event.headers?.origin;
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-headers": "authorization,content-type",
    "access-control-allow-methods": "GET,PUT,DELETE,OPTIONS",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}

let corsHeaders = {};

const json = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store", ...corsHeaders },
  body: body === undefined ? "" : JSON.stringify(body),
});

function parseBody(event) {
  if (!event.body) return {};
  const text = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

function cleanName(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, MAX_NAME);
}

function cleanSummary(value) {
  if (!value || typeof value !== "object") return {};
  const out = {};
  for (const key of ["season", "wave", "credits", "boughtCredits", "stars", "trophies", "lastActiveAt", "version"]) {
    if (typeof value[key] === "number" && Number.isFinite(value[key])) out[key] = value[key];
  }
  return out;
}

function view(item) {
  if (!item || typeof item.save !== "string") return { exists: false, rev: item?.rev ?? 0, profile: item?.profile ?? {} };
  return {
    exists: true,
    save: item.save,
    rev: item.rev,
    updatedAt: item.updatedAt,
    deviceId: item.deviceId ?? "",
    summary: item.summary ?? {},
    profile: item.profile ?? {},
  };
}

async function getItem(userId) {
  const { Item } = await db.send(new GetCommand({ TableName: TABLE, Key: { userId }, ConsistentRead: true }));
  return Item;
}

async function putSave(userId, body) {
  const { save, baseRev, deviceId } = body;
  if (typeof save !== "string" || save.length === 0 || save.length > MAX_SAVE_CHARS) return json(400, { message: "save must be a JSON string under 300 KB" });
  let parsed;
  try {
    parsed = JSON.parse(save);
  } catch {
    return json(400, { message: "save is not valid JSON" });
  }
  if (!parsed || typeof parsed !== "object" || typeof parsed.version !== "number") return json(400, { message: "save has no version" });
  if (!Number.isInteger(baseRev) || baseRev < 0) return json(400, { message: "baseRev must be a whole number" });
  const now = new Date().toISOString();
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { userId },
        UpdateExpression: "SET #save = :save, #rev = :rev, updatedAt = :now, deviceId = :device, summary = :summary",
        // Optimistic concurrency: a write must start from the revision the device last saw.
        ConditionExpression: baseRev === 0 ? "attribute_not_exists(#rev) OR #rev = :zero" : "#rev = :base",
        ExpressionAttributeNames: { "#save": "save", "#rev": "rev" },
        ExpressionAttributeValues: {
          ":save": save,
          ":rev": baseRev + 1,
          ":now": now,
          ":device": typeof deviceId === "string" ? deviceId.slice(0, 64) : "",
          ":summary": cleanSummary(body.summary),
          ...(baseRev === 0 ? { ":zero": 0 } : { ":base": baseRev }),
        },
      }),
    );
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException || error?.name === "ConditionalCheckFailedException") {
      return json(409, { conflict: true, current: view(await getItem(userId)) });
    }
    throw error;
  }
  return json(200, { rev: baseRev + 1, updatedAt: now });
}

async function putProfile(userId, body) {
  const profile = { displayName: cleanName(body.displayName) };
  await db.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { userId },
      UpdateExpression: "SET profile = :profile",
      ExpressionAttributeValues: { ":profile": profile },
    }),
  );
  return json(200, { profile });
}

async function deleteAccount(userId, username) {
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { userId } }));
  try {
    await cognito.send(new AdminDeleteUserCommand({ UserPoolId: USER_POOL_ID, Username: username }));
  } catch (error) {
    if (!(error instanceof UserNotFoundException || error?.name === "UserNotFoundException")) throw error;
  }
  return json(204);
}

export async function handler(event) {
  corsHeaders = cors(event);
  if (event.requestContext?.http?.method === "OPTIONS") return json(204);
  const claims = event.requestContext?.authorizer?.jwt?.claims ?? {};
  const userId = claims.sub;
  const username = claims["cognito:username"] ?? claims.username;
  // The authorizer accepts ID tokens only (audience = app client), so `sub` is always present.
  if (!userId || !username) return json(401, { message: "Not signed in" });
  const route = event.routeKey;
  try {
    if (route === "GET /save") return json(200, view(await getItem(userId)));
    if (route === "DELETE /account") return await deleteAccount(userId, username);
    const body = parseBody(event);
    if (!body) return json(400, { message: "Body must be JSON" });
    if (route === "PUT /save") return await putSave(userId, body);
    if (route === "PUT /profile") return await putProfile(userId, body);
    return json(404, { message: "Not found" });
  } catch (error) {
    console.error(route, error);
    return json(500, { message: "Something went wrong" });
  }
}
