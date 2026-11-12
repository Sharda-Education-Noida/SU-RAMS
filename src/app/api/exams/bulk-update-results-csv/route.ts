import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { jwtVerify } from "jose";
import { createRateLimiter } from "@/lib/rateLimit";

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const bulkResultsLimiter = createRateLimiter({ intervalMs: 60 * 1000 });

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

  const parts = trimmed.split(/[-/.]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const parsed = new Date(Date.UTC(year, month, day));
      if (!isNaN(parsed.getTime())) return parsed;
    } else {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      const parsed = new Date(Date.UTC(year, month, day));
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }
  return null;
}

function resolveResult(raw: string): string {
  const val = raw.trim().toUpperCase().replace(/\s+/g, "_");
  if (val === "PASS") return "PASS";
  if (val === "FAIL") return "FAIL";
  if (val === "RE_EXAM_REQUIRED" || val === "REEXAM" || val === "RE_EXAM" || val === "REEXAMREQUIRED") return "RE_EXAM_REQUIRED";
  if (val.includes("PASS")) return "PASS";
  if (val.includes("FAIL")) return "FAIL";
  if (val.includes("RE") || val.includes("EXAM")) return "RE_EXAM_REQUIRED";
  return "PASS";
}

export async function POST(req: NextRequest) {
  // Rate Limiting: 20 bulk result uploads per minute per IP
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = (forwarded ? forwarded.split(",")[0].trim() : null) || "127.0.0.1";
  const rateCheck = bulkResultsLimiter.check(ip, 20);
  if (!rateCheck.success) {
    return bulkResultsLimiter.rejectResponse(rateCheck, "Too many bulk result upload requests. Please wait before retrying.");
  }

  const auth = await checkAuth(req);
  const ALLOWED_ROLES = ["SUPER_ADMIN", "ADMIN", "RDC_ADMIN", "COORDINATOR", "DEAN", "VC"];

  if (!auth || !ALLOWED_ROLES.includes(auth.role as string)) {
    return NextResponse.json(
      { error: "Forbidden: You do not have permission to update exam results." },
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

    // Fetch existing scholars with their exams and results in descending chronological order
    const allDbScholars = await prisma.scholar.findMany({
      include: {
        courses: { include: { course: true } },
        exams: {
          include: { results: true, course: true },
          orderBy: { createdAt: "desc" }
        }
      }
    });

    let updatedCount = 0;
    let createdCount = 0;
    const matchedScholars: { systemId: string; name: string; marks: string; result: string; action: string }[] = [];
    const skippedIds: string[] = [];
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const rawRow = rows[i];
      const row: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        row[normalizeKey(k)] = typeof v === "string" ? v.trim() : v;
      }

      // Resolve System ID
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

      // Resolve marks & result fields
      const marksObtainedRaw =
        row["marksobtained"] ||
        row["marks"] ||
        row["obtained"] ||
        row["score"] ||
        row["marksscored"];
      const maximumMarksRaw =
        row["maximummarks"] ||
        row["maxmarks"] ||
        row["totalmarks"] ||
        row["outof"] ||
        row["max"];
      const resultRaw =
        row["result"] ||
        row["grade"] ||
        row["status"] ||
        row["examresult"] ||
        row["outcome"];
      const remarks =
        row["remarks"] ||
        row["comment"] ||
        row["comments"] ||
        row["note"] ||
        row["notes"] || "";
      const rawCourse = row["coursecode"] || row["course"] || row["subject"] || row["subjectcode"] || row["subcode"] || row["sub"] || row["courseid"];
      const rawDate = row["examdate"] || row["date"];

      // Summary-level upload (Pass GPA -> passCredit, CGPA -> cgpa by System ID, not subject-wise)
      const passGpaRaw = row["passgpa"] ?? row["passcredit"] ?? row["passcredits"];
      const cgpaRaw = row["cgpa"];
      const passFailRaw = row["passfail"] || resultRaw;

      if (!marksObtainedRaw && (passGpaRaw !== undefined || cgpaRaw !== undefined)) {
        const scholar = allDbScholars.find(
          (s) =>
            s.id === systemId ||
            (s.scholarId && s.scholarId.toLowerCase() === systemId.toLowerCase()) ||
            (s.enrollmentNumber && s.enrollmentNumber.toLowerCase() === systemId.toLowerCase())
        );

        if (!scholar) {
          if (!skippedIds.includes(systemId)) {
            skippedIds.push(systemId);
          }
          continue;
        }

        let parsedPassCredit: number | undefined = undefined;
        if (passGpaRaw !== undefined && String(passGpaRaw).trim() !== "") {
          const val = parseFloat(String(passGpaRaw));
          if (isNaN(val) || val < 0) {
            errors.push(`Row ${i + 1} (${systemId}): Invalid Pass GPA value "${passGpaRaw}".`);
            continue;
          }
          parsedPassCredit = Math.round(val);
        }

        let parsedCgpa: number | undefined = undefined;
        if (cgpaRaw !== undefined && String(cgpaRaw).trim() !== "") {
          const val = parseFloat(String(cgpaRaw));
          if (isNaN(val) || val < 0 || val > 10) {
            errors.push(`Row ${i + 1} (${systemId}): Invalid CGPA value "${cgpaRaw}".`);
            continue;
          }
          parsedCgpa = Math.round(val * 1000) / 1000;
        }

        if (parsedPassCredit === undefined && parsedCgpa === undefined) {
          errors.push(`Row ${i + 1} (${systemId}): Missing Pass GPA or CGPA value.`);
          continue;
        }

        await prisma.scholar.update({
          where: { id: scholar.id },
          data: {
            ...(parsedPassCredit !== undefined ? { passCredit: parsedPassCredit } : {}),
            ...(parsedCgpa !== undefined ? { cgpa: parsedCgpa } : {}),
          },
        });

        updatedCount++;
        const summaryResult = passFailRaw
          ? resolveResult(String(passFailRaw))
          : (parsedCgpa !== undefined && parsedCgpa >= 6 ? "PASS" : "FAIL");
        matchedScholars.push({
          systemId: scholar.scholarId || systemId,
          name: `${scholar.firstName} ${scholar.lastName}`,
          marks: `Pass Credit: ${parsedPassCredit ?? scholar.passCredit ?? "-"}, CGPA: ${parsedCgpa ?? scholar.cgpa ?? "-"}`,
          result: summaryResult,
          action: "Updated Credit & CGPA",
        });
        continue;
      }

      if (!marksObtainedRaw) {
        errors.push(`Row ${i + 1} (${systemId}): Missing Marks Obtained (or Pass GPA / CGPA).`);
        continue;
      }

      const marksObtained = parseFloat(marksObtainedRaw);
      const maximumMarks = parseFloat(maximumMarksRaw || "100");

      if (isNaN(marksObtained)) {
        errors.push(`Row ${i + 1} (${systemId}): Invalid Marks Obtained value "${marksObtainedRaw}".`);
        continue;
      }
      if (isNaN(maximumMarks)) {
        errors.push(`Row ${i + 1} (${systemId}): Invalid Maximum Marks value "${maximumMarksRaw}".`);
        continue;
      }

      // Auto-derive result if not provided
      let resultValue: string;
      if (resultRaw) {
        resultValue = resolveResult(resultRaw);
      } else {
        const pct = (marksObtained / maximumMarks) * 100;
        if (pct >= 50) resultValue = "PASS";
        else if (pct >= 40) resultValue = "RE_EXAM_REQUIRED";
        else resultValue = "FAIL";
      }

      // Match scholar in database (case-insensitive & trimmed)
      const scholar = allDbScholars.find(
        (s) =>
          s.id === systemId ||
          (s.scholarId && s.scholarId.toLowerCase() === systemId.toLowerCase()) ||
          (s.enrollmentNumber && s.enrollmentNumber.toLowerCase() === systemId.toLowerCase())
      );

      // If System ID is not found in DB scholars, skip it (only update matched scholars)
      if (!scholar) {
        if (!skippedIds.includes(systemId)) {
          skippedIds.push(systemId);
        }
        continue;
      }

      // Resolve target course
      let targetCourseId: string | undefined = undefined;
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
        if (matched) targetCourseId = matched.id;
      }

      // Fetch all candidate exams for this scholar (filtered by course if specified)
      const scholarExams = (scholar.exams || []).filter((e) =>
        targetCourseId ? e.courseId === targetCourseId : true
      );

      // An exam is considered verified if its result has status VERIFIED_RDC
      const isExamVerified = (exam: any) => {
        if (!exam.results || exam.results.length === 0) return false;
        return exam.results.some((r: any) => r.verificationStatus === "VERIFIED_RDC");
      };

      // Find the most recent exam that is NOT verified (never overwrite verified exam results)
      const unverifiedExam = scholarExams.find((e) => !isExamVerified(e));

      if (unverifiedExam) {
        // UPDATE existing unverified exam result (never touch verified exams)
        const existingResult = unverifiedExam.results?.[0];
        if (existingResult) {
          await prisma.result.update({
            where: { id: existingResult.id },
            data: {
              marksObtained,
              maximumMarks,
              result: resultValue,
              remarks: remarks || existingResult.remarks,
              verificationStatus: "PENDING"
            }
          });
          await prisma.exam.update({
            where: { id: unverifiedExam.id },
            data: { status: "COMPLETED", updatedAt: new Date() }
          });
          updatedCount++;
        } else {
          await prisma.result.create({
            data: {
              scholarId: scholar.id,
              courseId: unverifiedExam.courseId,
              examId: unverifiedExam.id,
              marksObtained,
              maximumMarks,
              result: resultValue,
              remarks: remarks || null,
              enteredById: auth.id as string,
              verificationStatus: "PENDING"
            }
          });
          await prisma.exam.update({
            where: { id: unverifiedExam.id },
            data: { status: "COMPLETED", updatedAt: new Date() }
          });
          createdCount++;
        }

        matchedScholars.push({
          systemId: scholar.scholarId || scholar.enrollmentNumber || scholar.id,
          name: `${scholar.firstName} ${scholar.lastName}`.trim(),
          marks: `${marksObtained} / ${maximumMarks}`,
          result: resultValue,
          action: "Updated Pending Exam"
        });
      } else {
        // IF ALL EXAMS ARE ALREADY VERIFIED (or no exam exists yet)
        // -> CREATE A NEW EXAM + RESULT RECORD to preserve historical verified results!
        const effectiveCourseId =
          targetCourseId ||
          scholar.courses?.[0]?.courseId ||
          scholar.exams[0]?.courseId ||
          defaultCourseId;

        if (!effectiveCourseId) {
          errors.push(`Row ${i + 1} (${systemId}): No course found to attach result to.`);
          continue;
        }

        const examDate = parseDate(rawDate) || new Date();

        const newExam = await prisma.exam.create({
          data: {
            scholarId: scholar.id,
            courseId: effectiveCourseId,
            examDate,
            startTime: "10:00 AM",
            endTime: "01:00 PM",
            examType: "REGULAR",
            status: "COMPLETED",
            createdById: auth.id as string
          }
        });

        await prisma.result.create({
          data: {
            scholarId: scholar.id,
            courseId: effectiveCourseId,
            examId: newExam.id,
            marksObtained,
            maximumMarks,
            result: resultValue,
            remarks: remarks || null,
            enteredById: auth.id as string,
            verificationStatus: "PENDING"
          }
        });
        createdCount++;

        matchedScholars.push({
          systemId: scholar.scholarId || scholar.enrollmentNumber || scholar.id,
          name: `${scholar.firstName} ${scholar.lastName}`.trim(),
          marks: `${marksObtained} / ${maximumMarks}`,
          result: resultValue,
          action: "Created New Exam Record (All Previous Verified)"
        });
      }
    }

    const matchedCount = matchedScholars.length;
    const skippedCount = skippedIds.length;

    let message = "";
    if (matchedCount > 0 && skippedCount > 0) {
      message = `Updated results for ${matchedCount} matched scholar(s). ${skippedCount} unmatched scholar(s) skipped.`;
    } else if (matchedCount > 0) {
      message = `Successfully updated exam results for all ${matchedCount} matched scholar(s).`;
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
