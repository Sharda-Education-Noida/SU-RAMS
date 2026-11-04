import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { jwtVerify } from "jose";
import { createRateLimiter } from "@/lib/rateLimit";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const bulkScheduleLimiter = createRateLimiter({ intervalMs: 60 * 1000 });

const secretKey = process.env.JWT_SECRET || "super-secret-fallback-key-change-in-production";
const key = new TextEncoder().encode(secretKey);

async function checkAuth(req: NextRequest) {
  const token = req.cookies.get("auth-token")?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    return payload;
  } catch {
    return null;
  }
}

function normalizeKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseDate(dateInput: any): Date | null {
  if (!dateInput) return null;

  // Handle Excel numeric serial dates (e.g. 45230 or "45230")
  if (typeof dateInput === "number" || (!isNaN(Number(dateInput)) && String(dateInput).trim().length >= 4 && String(dateInput).trim().length <= 6)) {
    const serial = Number(dateInput);
    if (serial > 20000 && serial < 80000) {
      const utcDays = Math.floor(serial - 25569);
      const utcValue = utcDays * 86400 * 1000;
      const parsed = new Date(utcValue);
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }

  const trimmed = String(dateInput).trim();
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) return d;

  // Try DD-MM-YYYY, DD/MM/YYYY, or DD.MM.YYYY
  const parts = trimmed.split(/[-/.]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      // YYYY-MM-DD
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const parsed = new Date(Date.UTC(year, month, day));
      if (!isNaN(parsed.getTime())) return parsed;
    } else {
      // DD-MM-YYYY
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      const parsed = new Date(Date.UTC(year, month, day));
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }

  return null;
}

function parseTimes(timeStr: string, rawStart?: string, rawEnd?: string): { startTime: string; endTime: string } {
  if (rawStart && rawEnd) {
    return { startTime: rawStart.trim(), endTime: rawEnd.trim() };
  }

  if (!timeStr) {
    return { startTime: "10:00 AM", endTime: "01:00 PM" };
  }

  const trimmed = timeStr.trim();
  const split = trimmed.split(/\s*[-–—]|(?:\s+to\s+)\s*/i);
  if (split.length >= 2) {
    return {
      startTime: split[0].trim(),
      endTime: split[1].trim()
    };
  }

  return {
    startTime: trimmed,
    endTime: "01:00 PM"
  };
}

export async function POST(req: NextRequest) {
  // Rate Limiting: 20 bulk uploads per minute per IP
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = (forwarded ? forwarded.split(",")[0].trim() : null) || "127.0.0.1";
  const rateCheck = bulkScheduleLimiter.check(ip, 20);
  if (!rateCheck.success) {
    return bulkScheduleLimiter.rejectResponse(rateCheck, "Too many bulk upload requests. Please wait before retrying.");
  }

  const auth = await checkAuth(req);
  const ALLOWED_ROLES = ["SUPER_ADMIN", "ADMIN", "RDC_ADMIN", "COORDINATOR", "DEAN", "VC"];

  if (!auth || !ALLOWED_ROLES.includes(auth.role as string)) {
    return NextResponse.json(
      { error: "Forbidden: You do not have permission to update exam schedules." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const rows: Record<string, any>[] = body.rows || [];

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "No rows found in CSV." }, { status: 400 });
    }

    const allCourses = await prisma.course.findMany();
    const defaultCourseId = allCourses[0]?.id;

    // Fetch existing scholars with their IDs and exams (with results)
    const allDbScholars = await prisma.scholar.findMany({
      include: {
        courses: { include: { course: true } },
        exams: {
          include: { results: true },
          orderBy: { createdAt: "desc" }
        }
      }
    });

    let updatedCount = 0;
    let createdCount = 0;
    const matchedScholars: { systemId: string; name: string; examDate: string; examTime: string }[] = [];
    const skippedIds: string[] = [];
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const rawRow = rows[i];
      const row: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        row[normalizeKey(k)] = typeof v === "string" ? v.trim() : v;
      }

      // System ID matching
      const rawSystemId =
        row["systemid"] ||
        row["scholarid"] ||
        row["scholarcode"] ||
        row["id"] ||
        row["enrollmentnumber"] ||
        row["enrollmentno"] ||
        row["enrollment"];

      if (!rawSystemId) {
        errors.push(`Row ${i + 1}: Missing System ID.`);
        continue;
      }

      const systemId = String(rawSystemId).trim();
      const rawDate = row["examdate"] || row["date"] || row["scheduledate"] || row["examdatetime"];
      const rawTime = row["examtime"] || row["time"] || row["timeinterval"] || row["timing"] || row["scheduletime"];
      const rawStartTime = row["starttime"] || row["start"] || row["from"];
      const rawEndTime = row["endtime"] || row["end"] || row["to"];
      const rawCourse = row["coursecode"] || row["course"] || row["subject"] || row["subjectcode"] || row["subcode"] || row["sub"] || row["courseid"];
      const examType = (row["examtype"] || row["type"] || "REGULAR").toUpperCase();

      const parsedExamDate = parseDate(rawDate);
      if (!parsedExamDate) {
        errors.push(`Row ${i + 1} (${systemId}): Invalid or missing Exam Date ("${rawDate}").`);
        continue;
      }

      const { startTime, endTime } = parseTimes(rawTime, rawStartTime, rawEndTime);

      // Match scholar in database by scholarId, enrollmentNumber, or id (case-insensitive)
      const scholar = allDbScholars.find(
        (s) =>
          s.id === systemId ||
          (s.scholarId && s.scholarId.toLowerCase() === systemId.toLowerCase()) ||
          (s.enrollmentNumber && s.enrollmentNumber.toLowerCase() === systemId.toLowerCase())
      );

      // If System ID is not found in DB scholars, skip it (as requested: only update matched scholars)
      if (!scholar) {
        if (!skippedIds.includes(systemId)) {
          skippedIds.push(systemId);
        }
        continue;
      }

      // Resolve which course(s) to schedule the exam for
      let targetCourseIds: string[] = [];

      if (rawCourse) {
        const cleanCourse = String(rawCourse).trim().toLowerCase().replace(/[\s_-]/g, "");
        const subAliasMap: Record<string, string> = {
          sub1: "PHD101",
          sub2: "PHD601",
          sub3: "PHD602",
          sub4: "PHD211",
          sub5: "PHD620",
          subject1: "PHD101",
          subject2: "PHD601",
          subject3: "PHD602",
          subject4: "PHD211",
          subject5: "PHD620",
        };
        const resolvedCode = subAliasMap[cleanCourse] || rawCourse;

        const matched = allCourses.find(
          (c) =>
            c.id === rawCourse ||
            c.courseCode.toLowerCase() === String(resolvedCode).toLowerCase() ||
            c.courseName.toLowerCase().includes(String(resolvedCode).toLowerCase())
        );
        if (matched) {
          targetCourseIds = [matched.id];
        }
      }

      if (targetCourseIds.length === 0) {
        // Prefer scholar's existing scheduled exam course, or allocated course, or default
        if (scholar.exams && scholar.exams.length > 0) {
          targetCourseIds = [scholar.exams[0].courseId];
        } else if (scholar.courses && scholar.courses.length > 0) {
          targetCourseIds = [scholar.courses[0].courseId];
        } else if (defaultCourseId) {
          targetCourseIds = [defaultCourseId];
        }
      }

      if (targetCourseIds.length === 0) {
        errors.push(`Row ${i + 1} (${systemId}): No course allocated or available to schedule exam.`);
        continue;
      }

      // Update unverified exam or create new exam if all exams are verified/graded
      for (const courseId of targetCourseIds) {
        const existingExams = await prisma.exam.findMany({
          where: {
            scholarId: scholar.id,
            courseId
          },
          include: { results: true },
          orderBy: { createdAt: "desc" }
        });

        // An exam is considered finalized/verified if:
        // 1. It has a verified result (verificationStatus === 'VERIFIED_RDC')
        // 2. OR it has declared result & marks
        const isExamFinalized = (exam: any) => {
          if (!exam.results || exam.results.length === 0) return false;
          return exam.results.some(
            (r: any) =>
              r.verificationStatus === "VERIFIED_RDC" ||
              (r.result && r.marksObtained != null)
          );
        };

        // Find the most recent exam that is NOT verified and does NOT have declared marks
        const unverifiedExam = existingExams.find((e) => !isExamFinalized(e));

        if (unverifiedExam) {
          // Update only the unverified / pending exam (never touch verified exams)
          await prisma.exam.update({
            where: { id: unverifiedExam.id },
            data: {
              examDate: parsedExamDate,
              startTime,
              endTime,
              examType,
              status: "SCHEDULED",
              updatedAt: new Date()
            }
          });
          updatedCount++;
        } else {
          // If all exams are verified/graded (or no exams exist) -> create a NEW exam!
          await prisma.exam.create({
            data: {
              scholarId: scholar.id,
              courseId,
              examDate: parsedExamDate,
              startTime,
              endTime,
              examType,
              status: "SCHEDULED",
              createdById: auth.id as string
            }
          });
          createdCount++;
        }
      }

      matchedScholars.push({
        systemId: scholar.scholarId || scholar.enrollmentNumber || scholar.id,
        name: `${scholar.firstName} ${scholar.lastName}`.trim(),
        examDate: parsedExamDate.toISOString().split("T")[0],
        examTime: `${startTime} - ${endTime}`
      });
    }

    const matchedCount = matchedScholars.length;
    const skippedCount = skippedIds.length;

    let message = "";
    if (matchedCount > 0 && skippedCount > 0) {
      message = `Updated ${matchedCount} matched scholar(s). ${skippedCount} unmatched scholar(s) skipped.`;
    } else if (matchedCount > 0) {
      message = `Successfully updated exam schedules for all ${matchedCount} matched scholar(s).`;
    } else {
      message = `No matching scholars found in database out of ${rows.length} CSV row(s).`;
    }

    return NextResponse.json({
      success: matchedCount > 0,
      message,
      matchedCount,
      matchedScholars,
      skippedCount,
      skippedIds,
      updatedCount,
      createdCount,
      errors
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
