import "server-only";

import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | undefined;

function readR2Configuration() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET_NAME;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return null;
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

export function getR2Configuration() {
  const configuration = readR2Configuration();
  if (!configuration) throw new Error("Configure R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID e R2_SECRET_ACCESS_KEY.");
  return configuration;
}

export function isR2Configured() {
  return Boolean(readR2Configuration());
}

export function getR2Client() {
  if (client) return client;
  const { accountId, accessKeyId, secretAccessKey } = getR2Configuration();
  client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return client;
}

export async function createEpisodeAssetDownloadUrl(key: string, fileName?: string) {
  const { bucket } = getR2Configuration();
  const asciiName = fileName?.replace(/[^a-zA-Z0-9 ._-]/g, "_").slice(-120);
  return getSignedUrl(getR2Client(), new GetObjectCommand({
    Bucket: bucket, Key: key,
    ...(asciiName ? { ResponseContentDisposition: `attachment; filename="${asciiName}"` } : {}),
  }), { expiresIn: 300 });
}
