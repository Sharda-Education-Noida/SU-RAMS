import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { promises as fs } from "fs";
import path from "path";
import { sensitiveActionLimiter } from "@/lib/rateLimit";

const secretKey = process.env.JWT_SECRET || "super-secret-fallback-key-change-in-production";
const key = new TextEncoder().encode(secretKey);

export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get("auth-token")?.value;
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { payload } = await jwtVerify(token, key);
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Rate Limiting: 25 uploads per minute per IP
    const forwarded = req.headers.get("x-forwarded-for");
    const ip = (forwarded ? forwarded.split(",")[0].trim() : null) || req.headers.get("x-real-ip") || "127.0.0.1";
    const rateCheck = sensitiveActionLimiter.check(ip, 25);
    if (!rateCheck.success) {
      return sensitiveActionLimiter.rejectResponse(rateCheck, "Upload rate limit exceeded. Please wait before uploading more files.");
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file uploaded" }, { status: 400 });

    // Max file size enforcement (50MB) to prevent disk exhaustion
    const MAX_FILE_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File size exceeds the 50MB limit." }, { status: 400 });
    }

    const ext = path.extname(file.name || "").toLowerCase();

    // Block dangerous executables
    const blockedExts = [".exe", ".bat", ".cmd", ".sh", ".vbs", ".js", ".scr", ".msi", ".dll", ".com", ".pif", ".jar", ".ps1"];
    if (blockedExts.includes(ext)) {
      return NextResponse.json({ error: "Executable files are not allowed." }, { status: 400 });
    }

    // Comprehensive list of allowed document, thesis, presentation, sheet, archive, and image extensions
    const allowedExts = [
      // Documents & Text
      ".pdf", ".doc", ".docx", ".odt", ".rtf", ".txt", ".tex", ".wpd", ".pages",
      // Presentations
      ".ppt", ".pptx", ".odp", ".key",
      // Spreadsheets & Data
      ".xls", ".xlsx", ".csv", ".ods", ".numbers",
      // Archives
      ".zip", ".rar", ".7z", ".tar", ".gz",
      // Images
      ".jpeg", ".jpg", ".png", ".webp", ".svg", ".bmp", ".tiff"
    ];

    const isAllowedExt = allowedExts.includes(ext);
    const isDocOrImageMime = 
      file.type.startsWith("application/") || 
      file.type.startsWith("image/") || 
      file.type.startsWith("text/") || 
      file.type === "" ||
      file.type === "application/octet-stream";

    if (!isAllowedExt && !isDocOrImageMime) {
      return NextResponse.json({ error: "Invalid file type. Please upload a valid document or image." }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const uploadDir = path.join(process.cwd(), "public/uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const rawBase = path.basename(file.name || "upload");
    const safeName = rawBase.replace(/[^a-zA-Z0-9.-]/g, "_").replace(/\.+/g, ".");
    const filename = uniqueSuffix + "-" + safeName;
    const filepath = path.join(uploadDir, filename);

    await fs.writeFile(filepath, buffer);

    const publicPath = "/uploads/" + filename;

    return NextResponse.json({ 
      message: "File uploaded successfully",
      fileName: file.name,
      filePath: publicPath,
      url: publicPath,
      fileSize: file.size,
      mimeType: file.type
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}