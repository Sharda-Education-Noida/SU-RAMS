import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import path from 'path';

// Load S3 configuration from environment variables (trimmed to prevent accidental whitespace)
const region = (process.env.AWS_REGION || 'ap-south-1').trim();
const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || '').trim();
const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
const bucketName = (process.env.AWS_BUCKET_NAME || '').trim();
const uploadPrefix = (process.env.AWS_S3_UPLOAD_PATH || 'rams/').trim().replace(/^\/+/, '');
const storageDomain = process.env.NEXT_PUBLIC_STORAGE_DOMAIN
  ? process.env.NEXT_PUBLIC_STORAGE_DOMAIN.trim().replace(/\/+$/, '')
  : '';

// Singleton S3Client with persistent HTTP connections for performance optimization
let s3ClientInstance: S3Client | null = null;

export function getS3Client(): S3Client {
  if (!s3ClientInstance) {
    if (!accessKeyId || !secretAccessKey || !bucketName) {
      throw new Error('AWS S3 configuration is missing required environment variables (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_BUCKET_NAME).');
    }

    s3ClientInstance = new S3Client({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return s3ClientInstance;
}

export interface UploadResult {
  key: string;
  url: string;
  filePath: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

/**
 * Uploads a file buffer directly to AWS S3 and returns the CloudFront / S3 URL.
 * Memory-efficient, avoids writing to local disk, and enforces secure key naming.
 */
export async function uploadToS3({
  buffer,
  originalName,
  mimeType,
  subFolder = 'documents',
}: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  subFolder?: string;
}): Promise<UploadResult> {
  const client = getS3Client();

  // Sanitize filename to prevent any path traversal or encoding issues
  const rawBase = path.basename(originalName || 'upload');
  const safeName = rawBase
    .replace(/[^a-zA-Z0-9.-]/g, '_')
    .replace(/\.+/g, '.');

  // Unique timestamp + random entropy to eliminate collisions and prevent key enumeration
  const uniquePrefix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const cleanSubFolder = subFolder ? subFolder.replace(/^\/+|\/+$/g, '') + '/' : '';
  const s3Key = `${uploadPrefix}${cleanSubFolder}${uniquePrefix}-${safeName}`;

  // Upload to S3 with optimized metadata and Content-Type
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: s3Key,
    Body: buffer,
    ContentType: mimeType || 'application/octet-stream',
    // Set ContentDisposition so browsers handle safe viewing and correct file names
    ContentDisposition: `inline; filename="${safeName}"`,
  });

  await client.send(command);

  // Build the CDN / Public URL
  // If NEXT_PUBLIC_STORAGE_DOMAIN (CloudFront) is provided, route through CloudFront for performance
  let fileUrl = '';
  if (storageDomain) {
    fileUrl = `${storageDomain}/${s3Key}`;
  } else {
    fileUrl = `https://${bucketName}.s3.${region}.amazonaws.com/${s3Key}`;
  }

  return {
    key: s3Key,
    url: fileUrl,
    filePath: fileUrl, // Keep filePath identical to url for seamless frontend consumption
    fileName: safeName,
    fileSize: buffer.length,
    mimeType,
  };
}

/**
 * Deletes an object from AWS S3 (optional cleanup utility)
 */
export async function deleteFromS3(fileUrlOrKey: string): Promise<boolean> {
  try {
    const client = getS3Client();
    let key = fileUrlOrKey;

    if (fileUrlOrKey.startsWith('http://') || fileUrlOrKey.startsWith('https://')) {
      const url = new URL(fileUrlOrKey);
      key = url.pathname.replace(/^\/+/, '');
    }

    if (!key) return false;

    const command = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    });

    await client.send(command);
    return true;
  } catch (error) {
    console.error('Error deleting from S3:', error);
    return false;
  }
}
