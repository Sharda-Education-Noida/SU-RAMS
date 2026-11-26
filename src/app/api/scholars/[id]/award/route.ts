import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { jwtVerify } from "jose";
import { sendThesisExpiryAlertEmail, sendThesisAssignedEmail } from "@/lib/mailer";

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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;

    const [scholar, awardDoc] = await Promise.all([
      prisma.scholar.findUnique({
        where: { id },
        include: {
          school: true,
          department: true,
        }
      }),
      prisma.scholarDocument.findFirst({
        where: {
          scholarId: id,
          documentType: "AWARD"
        },
        orderBy: { updatedAt: "desc" }
      })
    ]);

    if (!scholar) {
      return NextResponse.json({ error: "Scholar not found" }, { status: 404 });
    }

    // IDOR Defense: Scholars / Students can only view their own award status
    const roleName = auth.role as string;
    if (roleName === 'SCHOLAR' || roleName === 'STUDENT') {
      if (scholar.email !== auth.email) {
        return NextResponse.json({ error: "Forbidden: You cannot access other scholars' award records." }, { status: 403 });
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

    let awardData: any = null;
    if (awardDoc && awardDoc.remarks) {
      try {
        awardData = JSON.parse(awardDoc.remarks);
      } catch {
        awardData = null;
      }
    }

    const thesisDateVal = awardData?.thesisDate || "";
    const currentPhdStatus = awardData?.phdStatus || awardData?.progressStatus || (scholar.status === "AWARDED" ? "AWARDED" : "");
    const isThesisSubmitted = currentPhdStatus === "THESIS_SUBMITTED" || currentPhdStatus === "AWARDED";

    let daysCompleted = 0;
    let daysRemaining = 60;
    let isExpired = false;
    let has50DaysAlert = false;

    if (thesisDateVal) {
      const assignedTime = new Date(thesisDateVal).getTime();
      const diffTime = Date.now() - assignedTime;
      daysCompleted = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
      daysRemaining = Math.max(0, 60 - daysCompleted);

      // Alert only triggers if thesis is NOT submitted yet!
      if (!isThesisSubmitted) {
        isExpired = daysCompleted >= 60;
        has50DaysAlert = daysCompleted >= 50 && daysCompleted < 60;

        // Auto send email when 50 days completed AND not Thesis Submitted
        if ((has50DaysAlert || isExpired) && scholar.email && !awardData?.thesisAlertEmailSentAt) {
          const emailResult = await sendThesisExpiryAlertEmail({
            to: scholar.email,
            scholarName: `${scholar.firstName} ${scholar.lastName}`,
            scholarId: scholar.scholarId,
            enrollmentNo: scholar.enrollmentNumber,
            thesisDate: thesisDateVal,
            daysCompleted,
            daysRemaining
          });

          if (emailResult.success) {
            awardData = {
              ...awardData,
              thesisAlertEmailSentAt: new Date().toISOString(),
              thesisAlertEmailRecipient: scholar.email
            };
            if (awardDoc) {
              await prisma.scholarDocument.update({
                where: { id: awardDoc.id },
                data: { remarks: JSON.stringify(awardData) }
              });
            }
          }
        }
      }
    }

    const defaultData = {
      scholarId: scholar.scholarId,
      scholarName: `${scholar.firstName} ${scholar.lastName}`,
      enrollmentNumber: scholar.enrollmentNumber,
      scholarEmail: scholar.email,
      thesisDate: thesisDateVal,
      defanceVivaDate: awardData?.defanceVivaDate || awardData?.vivaDate || "",
      phdStatus: currentPhdStatus,
      status: scholar.status || awardData?.status || "ACTIVE",
      daysCompleted,
      daysRemaining,
      isExpired,
      has50DaysAlert,
      isThesisSubmitted,
      thesisAssignedEmailSentAt: awardData?.thesisAssignedEmailSentAt || null,
      thesisAlertEmailSentAt: awardData?.thesisAlertEmailSentAt || null,
      thesisAlertEmailRecipient: awardData?.thesisAlertEmailRecipient || null,
      awardStatus: scholar.status === "AWARDED" ? "AWARDED" : (awardData?.awardStatus || "PENDING"),
      verificationStatus: awardDoc?.verificationStatus || "PENDING",
      updatedAt: awardDoc?.updatedAt || null
    };

    return NextResponse.json({
      success: true,
      award: {
        ...defaultData,
        ...awardData,
        id: awardDoc?.id,
        scholarStatus: scholar.status
      }
    });
  } catch (error: any) {
    console.error("Failed to fetch award details:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await checkAuth(req);
  const ALLOWED_ROLES = ["SUPER_ADMIN", "ADMIN", "RDC_ADMIN", "COORDINATOR", "DEAN", "VC"];
  if (!auth || !ALLOWED_ROLES.includes(auth.role as string)) {
    return NextResponse.json({ error: "Forbidden: You do not have permission to modify award status." }, { status: 403 });
  }

  try {
    const { id } = await params;
    const body = await req.json();

    const [scholar, existing] = await Promise.all([
      prisma.scholar.findUnique({ where: { id } }),
      prisma.scholarDocument.findFirst({
        where: {
          scholarId: id,
          documentType: "AWARD"
        }
      })
    ]);

    if (!scholar) {
      return NextResponse.json({ error: "Scholar not found" }, { status: 404 });
    }

    // IDOR Defense: Scholars / Students can only view their own award status
    const roleName = auth.role as string;
    if (roleName === 'SCHOLAR' || roleName === 'STUDENT') {
      if (scholar.email !== auth.email) {
        return NextResponse.json({ error: "Forbidden: You cannot access other scholars' award records." }, { status: 403 });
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

    let currentData: any = {};
    if (existing?.remarks) {
      try {
        currentData = JSON.parse(existing.remarks);
      } catch {}
    }

    const newThesisDate = body.thesisDate ?? currentData.thesisDate ?? "";
    const newDefanceVivaDate = body.defanceVivaDate ?? body.vivaDate ?? currentData.defanceVivaDate ?? currentData.vivaDate ?? "";
    const newPhdStatus = body.phdStatus ?? currentData.phdStatus ?? "";
    const newStatus = body.status ?? currentData.status ?? scholar.status ?? "ACTIVE";

    const isThesisSubmitted = newPhdStatus === "THESIS_SUBMITTED" || newPhdStatus === "AWARDED";

    // Track assigned email dispatch
    let assignedEmailSentAt = currentData.thesisAssignedEmailSentAt || null;
    let alertEmailSentAt = currentData.thesisAlertEmailSentAt || null;
    let alertEmailRecipient = currentData.thesisAlertEmailRecipient || null;

    // 1. Auto send email when Thesis Date is assigned/changed
    const isNewDateAssigned = Boolean(newThesisDate && newThesisDate !== currentData.thesisDate);
    if (isNewDateAssigned) {
      alertEmailSentAt = null; // Reset 50-day alert for the new date
      if (scholar.email) {
        const assignedResult = await sendThesisAssignedEmail({
          to: scholar.email,
          scholarName: `${scholar.firstName} ${scholar.lastName}`,
          scholarId: scholar.scholarId,
          enrollmentNo: scholar.enrollmentNumber,
          thesisDate: newThesisDate
        });
        if (assignedResult.success) {
          assignedEmailSentAt = new Date().toISOString();
        }
      }
    }

    let daysCompleted = 0;
    let daysRemaining = 60;
    let isExpired = false;
    let has50DaysAlert = false;

    if (newThesisDate) {
      const assignedTime = new Date(newThesisDate).getTime();
      const diffTime = Date.now() - assignedTime;
      daysCompleted = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
      daysRemaining = Math.max(0, 60 - daysCompleted);

      // Alert only triggers if thesis is NOT submitted yet!
      if (!isThesisSubmitted) {
        isExpired = daysCompleted >= 60;
        has50DaysAlert = daysCompleted >= 50 && daysCompleted < 60;

        // 2. Auto send email when 50 days completed AND not Thesis Submitted
        if ((has50DaysAlert || isExpired) && scholar.email && !alertEmailSentAt) {
          const emailResult = await sendThesisExpiryAlertEmail({
            to: scholar.email,
            scholarName: `${scholar.firstName} ${scholar.lastName}`,
            scholarId: scholar.scholarId,
            enrollmentNo: scholar.enrollmentNumber,
            thesisDate: newThesisDate,
            daysCompleted,
            daysRemaining
          });

          if (emailResult.success) {
            alertEmailSentAt = new Date().toISOString();
            alertEmailRecipient = scholar.email;
          }
        }
      }
    }

    // Update scholar.status if changed
    if (newStatus && newStatus !== scholar.status) {
      await prisma.scholar.update({
        where: { id },
        data: { status: newStatus }
      });
    }

    const mergedData = {
      ...currentData,
      ...body,
      thesisDate: newThesisDate,
      defanceVivaDate: newDefanceVivaDate,
      phdStatus: newPhdStatus,
      status: newStatus,
      daysCompleted,
      daysRemaining,
      isExpired,
      has50DaysAlert,
      isThesisSubmitted,
      thesisAssignedEmailSentAt: assignedEmailSentAt,
      thesisAlertEmailSentAt: alertEmailSentAt,
      thesisAlertEmailRecipient: alertEmailRecipient,
      updatedAt: new Date().toISOString()
    };

    const remarksPayload = JSON.stringify(mergedData);

    let savedDoc;
    if (existing) {
      savedDoc = await prisma.scholarDocument.update({
        where: { id: existing.id },
        data: {
          remarks: remarksPayload,
          documentName: "Ph.D. Award Record",
          isSubmitted: true,
          verificationStatus: body.verificationStatus || existing.verificationStatus
        }
      });
    } else {
      savedDoc = await prisma.scholarDocument.create({
        data: {
          scholarId: id,
          documentType: "AWARD",
          documentName: "Ph.D. Award Record",
          filePath: "/documents/award-record",
          isSubmitted: true,
          verificationStatus: "PENDING",
          remarks: remarksPayload,
          uploadedById: (auth as any).id || (auth as any).userId || null
        }
      });
    }

    return NextResponse.json({ 
      success: true, 
      doc: savedDoc, 
      award: {
        ...mergedData,
        scholarEmail: scholar.email
      }
    });
  } catch (error: any) {
    console.error("Failed to save award details:", error);
    return NextResponse.json({ error: error.message || "Failed to save award" }, { status: 500 });
  }
}
