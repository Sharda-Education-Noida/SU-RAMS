import { NextRequest, NextResponse } from "next/server";
import prisma from '@/lib/prisma';
import { jwtVerify } from "jose";

const secretKey = process.env.JWT_SECRET || "super-secret-fallback-key-change-in-production";
const key = new TextEncoder().encode(secretKey);

let dbAltered = false;
async function ensureRemarksColumnText() {
  if (dbAltered) return;
  try {
    await prisma.$executeRawUnsafe("ALTER TABLE `ScholarDocument` MODIFY `remarks` TEXT");
    dbAltered = true;
  } catch (err) {
    // Already altered or not permitted
  }
}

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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await ensureRemarksColumnText();
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;

    const scholar = await prisma.scholar.findUnique({ where: { id }, select: { email: true, schoolId: true, departmentId: true } });
    if (!scholar) return NextResponse.json({ error: "Scholar not found" }, { status: 404 });

    const roleName = auth.role as string;
    if (roleName === 'SCHOLAR' || roleName === 'STUDENT') {
      if (scholar.email !== auth.email) {
        return NextResponse.json({ error: "Forbidden: You cannot access other scholars' progress reports." }, { status: 403 });
      }
    }

    // Role-based scoping: DEAN and COORDINATOR can only view scholars from their own school
    if (roleName === 'DEAN' || roleName === 'COORDINATOR') {
      const user = await prisma.user.findUnique({
        where: { id: auth.id as string },
        select: { schoolId: true }
      });
      const userSchoolId = user?.schoolId || (auth.schoolId as string);
      if (userSchoolId && scholar.schoolId !== userSchoolId) {
        return NextResponse.json({ error: "Forbidden: You can only view scholars from your own school." }, { status: 403 });
      }
    }

    // Role-based scoping: HOD can only view scholars from their own department
    if (roleName === 'HOD') {
      const user = await prisma.user.findUnique({
        where: { id: auth.id as string },
        select: { departmentId: true }
      });
      const userDepartmentId = user?.departmentId || (auth.departmentId as string);
      if (userDepartmentId && scholar.departmentId !== userDepartmentId) {
        return NextResponse.json({ error: "Forbidden: You can only view scholars from your own department." }, { status: 403 });
      }
    }

    const reports = await prisma.scholarDocument.findMany({
      where: {
        scholarId: id,
        documentType: "SEM_PROGRESS"
      },
      orderBy: {
        documentNo: "asc"
      }
    });

    const parsedReports = reports.map((doc) => {
      let extraData: any = {};
      try {
        if (doc.remarks) {
          if (doc.remarks.trim().startsWith("{")) {
            extraData = JSON.parse(doc.remarks);
          }
        }
      } catch {}

      return {
        id: doc.id,
        semesterNo: doc.documentNo || 1,
        semesterName: doc.documentName || `Semester ${doc.documentNo || 1}`,
        progressReportUrl: doc.filePath,
        fileName: doc.fileName,
        registrationFormUrl: extraData.registrationFormUrl || "",
        registrationFormName: extraData.registrationFormName || "",
        feeReceiptUrl: extraData.feeReceiptUrl || "",
        academicSession: extraData.academicSession || "",
        evaluation: extraData.evaluation || "PENDING",
        registrationDate: extraData.registrationDate || "",
        remarks: extraData.userRemarks || (doc.remarks && !doc.remarks.startsWith("{") ? doc.remarks : ""),
        verificationStatus: doc.verificationStatus || "PENDING_VERIFICATION",
        uploadedAt: doc.uploadedAt,
        verifiedAt: doc.verifiedAt
      };
    });

    return NextResponse.json({ reports: parsedReports });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await ensureRemarksColumnText();
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await req.json();

    const semesterNo = Number(body.semesterNo) || 1;
    const documentName = body.semesterName || `Semester ${semesterNo} Progress Report`;

    const metadata = JSON.stringify({
      registrationFormUrl: body.registrationFormUrl || "",
      registrationFormName: body.registrationFormName || "",
      feeReceiptUrl: body.feeReceiptUrl || "",
      academicSession: body.academicSession || "",
      evaluation: body.evaluation || "SATISFACTORY",
      registrationDate: body.registrationDate || new Date().toISOString().split("T")[0],
      userRemarks: body.remarks || ""
    });

    // If an ID is provided or a report already exists for this semester, update it
    const targetId = body.id || (await prisma.scholarDocument.findFirst({
      where: {
        scholarId: id,
        documentType: "SEM_PROGRESS",
        documentNo: semesterNo
      }
    }))?.id;

    if (targetId) {
      // Update existing
      const updated = await prisma.scholarDocument.update({
        where: { id: targetId },
        data: {
          documentNo: semesterNo,
          documentName,
          filePath: body.progressReportUrl || "",
          fileName: body.fileName || "progress_report.pdf",
          isSubmitted: Boolean(body.progressReportUrl || body.registrationFormUrl),
          remarks: metadata,
          verificationStatus: body.verificationStatus || "PENDING_VERIFICATION"
        }
      });
      return NextResponse.json({ report: updated });
    }

    // Create new
    const created = await prisma.scholarDocument.create({
      data: {
        scholarId: id,
        documentType: "SEM_PROGRESS",
        documentName,
        documentNo: semesterNo,
        filePath: body.progressReportUrl || "",
        fileName: body.fileName || "progress_report.pdf",
        isSubmitted: Boolean(body.progressReportUrl || body.registrationFormUrl),
        remarks: metadata,
        verificationStatus: body.verificationStatus || "PENDING_VERIFICATION",
        uploadedById: auth.userId as string
      }
    });

    return NextResponse.json({ report: created });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const reportId = searchParams.get("reportId");

    if (!reportId) {
      return NextResponse.json({ error: "Missing reportId" }, { status: 400 });
    }

    await prisma.scholarDocument.delete({
      where: { id: reportId }
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { reportId, status } = body;

    if (!reportId) {
      return NextResponse.json({ error: "Missing reportId" }, { status: 400 });
    }

    const updated = await prisma.scholarDocument.update({
      where: { id: reportId },
      data: {
        verificationStatus: status,
        verifiedById: auth.userId as string,
        verifiedAt: new Date()
      }
    });

    return NextResponse.json({ report: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
