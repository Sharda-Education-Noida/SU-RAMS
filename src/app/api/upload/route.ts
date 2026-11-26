import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import path from "path";
import { sensitiveActionLimiter } from "@/lib/rateLimit";
import { uploadToS3 } from "@/lib/s3";

const secretKey = process.env.JWT_SECRET || "super-secret-fallback-key-change-in-production";
const key = new TextEncoder().encode(secretKey);

export async function POST(req: NextRequest) {
  try {
    // 1. Authentication Check
    const token = req.cookies.get("auth-token")?.value;
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { payload } = await jwtVerify(token, key);
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // 2. Rate Limiting (25 uploads per minute per IP)
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = (forwarded ? forwarded.split(",")[0].trim() : null) || req.headers.get("x-real-ip") || "127.0.0.1";
    const rateCheck = sensitiveActionLimiter.check(ip, 25);
    if (!rateCheck.success) {
      return sensitiveActionLimiter.rejectResponse(rateCheck, "Upload rate limit exceeded. Please wait before uploading more files.");
    }

    // 3. Form Data & File Retrieval
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });

    // 4. File Size Enforcement (Max 50MB to prevent DoS)
    const MAX_FILE_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File size exceeds the 50MB limit." }, { status: 400 });
    }

    const ext = path.extname(file.name || "").toLowerCase();

    // 5. Block dangerous executables and scripts
    const blockedExts = [
      ".exe", ".bat", ".cmd", ".sh", ".vbs", ".js", ".scr", ".msi", ".dll", 
      ".com", ".pif", ".jar", ".ps1", ".svg", ".htm", ".html", ".php", ".py"
    ];
    if (blockedExts.includes(ext)) {
      return NextResponse.json({ error: "Executable or scriptable file types are not permitted." }, { status: 400 });
    }

    // 6. Strict allowlist for academic & research documentation
    const allowedExts = [
      // Documents & Text
      ".pdf", ".doc", ".docx", ".odt", ".rtf", ".txt", ".tex", ".wpd", ".pages",
      // Presentations
      ".ppt", ".pptx", ".odp", ".key",
      // Spreadsheets & Tabular Data
      ".xls", ".xlsx", ".csv", ".ods", ".numbers",
      // Research Archives
      ".zip", ".rar", ".7z", ".tar", ".gz",
      // Raster Images
      ".jpeg", ".jpg", ".png", ".webp", ".bmp", ".tiff"
    ];

    const isAllowedExt = allowedExts.includes(ext);
    const isDocOrImageMime = 
      file.type.startsWith("application/") || 
      file.type.startsWith("image/") || 
      file.type.startsWith("text/") || 
      file.type === "" ||
      file.type === "application/octet-stream";

    if (!isAllowedExt || !isDocOrImageMime) {
      return NextResponse.json({ 
        error: "Invalid file type. Please upload a valid research document, thesis, presentation, or image." 
      }, { status: 400 });
    }

    // 7. Direct memory buffer extraction (no local disk storage)
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Subfolder category (e.g. "matriculation", "presentations", "thesis")
    const subFolderParam = (formData.get("folder") as string) || "documents";
    const safeSubFolder = subFolderParam.replace(/[^a-zA-Z0-9_-]/g, "");

    // 8. Upload strictly to AWS S3 & CloudFront CDN
    try {
      const uploadResult = await uploadToS3({
        buffer,
        originalName: file.name,
        mimeType: file.type || "application/octet-stream",
        subFolder: safeSubFolder,
      });

      return NextResponse.json({ 
        message: "File uploaded successfully to AWS S3",
        fileName: uploadResult.fileName,
        filePath: uploadResult.url,
        url: uploadResult.url,
        s3Key: uploadResult.key,
        fileSize: uploadResult.fileSize,
        mimeType: uploadResult.mimeType,
        storage: "s3"
      });
    } catch (s3Error: any) {
      console.error("[AWS S3 Error]:", s3Error);
      return NextResponse.json({ 
        error: `AWS S3 Upload Error (${s3Error.Code || s3Error.name || 'S3_ERROR'}): ${s3Error.message || 'Failed to upload to S3'}. Please verify AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in .env.` 
      }, { status: 400 });
    }

  } catch (error: any) {
    console.error("Upload error:", error);
    return NextResponse.json({ 
      error: error.message || "Failed to process upload" 
    }, { status: 500 });
  }
}
