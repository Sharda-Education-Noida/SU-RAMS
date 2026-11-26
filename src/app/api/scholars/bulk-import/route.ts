import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { jwtVerify } from "jose";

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

export async function POST(req: NextRequest) {
  const auth = await checkAuth(req);
  const ALLOWED_ROLES = ["SUPER_ADMIN", "ADMIN", "RDC_ADMIN", "COORDINATOR", "DEAN", "VC"];

  if (!auth || !ALLOWED_ROLES.includes(auth.role as string)) {
    return NextResponse.json({ error: "Forbidden: Insufficient permissions to import scholars." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const rows: Record<string, any>[] = body.rows || [];

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: "No rows provided in CSV data." }, { status: 400 });
    }

    // Pre-fetch all schools and departments to resolve names/codes efficiently
    const schools = await prisma.school.findMany();
    const departments = await prisma.department.findMany();

    const results = {
      total: rows.length,
      imported: 0,
      updated: 0,
      failed: 0,
      errors: [] as string[]
    };

    for (let i = 0; i < rows.length; i++) {
      const rawRow = rows[i];
      // Normalize row keys
      const row: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        row[normalizeKey(k)] = typeof v === "string" ? v.trim() : v;
      }

      const scholarId = row["scholarid"] || row["id"] || row["scholarcode"];
      const enrollmentNumber = row["enrollmentnumber"] || row["enrollmentno"] || row["enrollment"] || row["enrollmentid"];
      const firstName = row["firstname"] || row["fname"] || row["name"]?.split(" ")[0];
      const lastName = row["lastname"] || row["lname"] || (row["name"] ? row["name"].split(" ").slice(1).join(" ") : "");
      const email = row["email"] || row["emailid"] || row["emailaddress"];
      const phone = row["phone"] || row["mobile"] || row["contact"] || "";
      const gender = row["gender"] || "Other";
      const program = row["program"] || row["course"] || "Ph.D.";
      const status = (row["status"] || "ACTIVE").toUpperCase();
      const country = row["country"] || "India";
      const state = row["state"] || "";
      const category = row["category"] || "";

      if (!scholarId || !enrollmentNumber || !firstName || !email) {
        results.failed++;
        results.errors.push(`Row ${i + 1}: Missing required fields (scholarId, enrollmentNumber, firstName, or email).`);
        continue;
      }

      // Resolve School
      const rawSchool = row["school"] || row["schoolid"] || row["schoolcode"] || row["schoolname"] || "";
      let matchedSchool = schools.find(
        (s) =>
          s.id === rawSchool ||
          s.schoolCode.toLowerCase() === rawSchool.toLowerCase() ||
          s.schoolName.toLowerCase().includes(rawSchool.toLowerCase())
      );

      let matchedDept: any = undefined;
      if (auth.role === 'HOD' && auth.departmentId) {
        matchedDept = departments.find((d) => d.id === auth.departmentId);
        if (matchedDept?.schoolId) {
          matchedSchool = schools.find((s) => s.id === matchedDept.schoolId);
        }
      } else if ((auth.role === 'DEAN' || auth.role === 'COORDINATOR') && auth.schoolId) {
        matchedSchool = schools.find((s) => s.id === auth.schoolId);
      } else if (!matchedSchool && schools.length > 0) {
        matchedSchool = schools[0];
      }

      if (!matchedSchool) {
        results.failed++;
        results.errors.push(`Row ${i + 1}: No valid school found in the system.`);
        continue;
      }

      // Resolve Department
      const rawDept = row["department"] || row["departmentid"] || row["dept"] || row["departmentcode"] || row["departmentname"] || "";
      if (!matchedDept) {
        matchedDept = departments.find(
          (d) =>
            d.schoolId === matchedSchool?.id &&
            (d.id === rawDept ||
              d.departmentCode.toLowerCase() === rawDept.toLowerCase() ||
              d.departmentName.toLowerCase().includes(rawDept.toLowerCase()))
        );
      }

      if (!matchedDept) {
        // Fallback to any department in that school or overall
        matchedDept = departments.find((d) => d.schoolId === matchedSchool?.id) || departments[0];
      }

      if (!matchedDept) {
        results.failed++;
        results.errors.push(`Row ${i + 1}: No valid department found for school ${matchedSchool.schoolName}.`);
        continue;
      }

      try {
        const existing = await prisma.scholar.findFirst({
          where: {
            OR: [
              { scholarId },
              { enrollmentNumber },
              { email }
            ]
          }
        });

        if (existing) {
          if (!['SUPER_ADMIN', 'ADMIN', 'RDC_ADMIN'].includes(auth.role as string)) {
            results.failed++;
            results.errors.push(`Row ${i + 1}: Scholar ${scholarId} already exists. Only RDC Admin or Super Admin can update existing scholars.`);
            continue;
          }
          await prisma.scholar.update({
            where: { id: existing.id },
            data: {
              firstName,
              lastName: lastName || existing.lastName,
              phone: phone || existing.phone,
              gender: gender || existing.gender,
              program: program || existing.program,
              status: status || existing.status,
              country: country || existing.country,
              state: state || existing.state,
              category: category || existing.category,
              schoolId: matchedSchool.id,
              departmentId: matchedDept.id
            }
          });
          results.updated++;
        } else {
          await prisma.scholar.create({
            data: {
              scholarId,
              enrollmentNumber,
              firstName,
              lastName: lastName || "",
              email,
              phone,
              gender,
              program,
              status,
              country,
              state,
              category,
              schoolId: matchedSchool.id,
              departmentId: matchedDept.id
            }
          });
          results.imported++;
        }
      } catch (err: any) {
        results.failed++;
        results.errors.push(`Row ${i + 1} (${scholarId}): ${err.message}`);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Bulk import completed: ${results.imported} created, ${results.updated} updated, ${results.failed} failed.`,
      results
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
