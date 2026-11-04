import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { jwtVerify } from "jose";
import { sendThesisExpiryAlertEmail } from "@/lib/mailer";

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

export async function POST(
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

    if (!scholar.email) {
      return NextResponse.json({ error: "Scholar does not have a registered email address" }, { status: 400 });
    }

    let awardData: any = {};
    if (awardDoc?.remarks) {
      try {
        awardData = JSON.parse(awardDoc.remarks);
      } catch {}
    }

    const thesisDateVal = awardData.thesisDate || "";
    if (!thesisDateVal) {
      return NextResponse.json({ error: "No Thesis Date has been assigned for this scholar yet." }, { status: 400 });
    }

    const assignedTime = new Date(thesisDateVal).getTime();
    const diffTime = Date.now() - assignedTime;
    const daysCompleted = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    const daysRemaining = Math.max(0, 60 - daysCompleted);

    const emailResult = await sendThesisExpiryAlertEmail({
      to: scholar.email,
      scholarName: `${scholar.firstName} ${scholar.lastName}`,
      scholarId: scholar.scholarId,
      enrollmentNo: scholar.enrollmentNumber,
      thesisDate: thesisDateVal,
      daysCompleted,
      daysRemaining
    });

    if (!emailResult.success) {
      return NextResponse.json({ error: emailResult.error || "Failed to send email" }, { status: 500 });
    }

    const updatedAwardData = {
      ...awardData,
      thesisAlertEmailSentAt: new Date().toISOString(),
      thesisAlertEmailRecipient: scholar.email
    };

    if (awardDoc) {
      await prisma.scholarDocument.update({
        where: { id: awardDoc.id },
        data: {
          remarks: JSON.stringify(updatedAwardData)
        }
      });
    }

    return NextResponse.json({
      success: true,
      message: `Alert email sent successfully to ${scholar.email}`,
      sentAt: updatedAwardData.thesisAlertEmailSentAt
    });
  } catch (error: any) {
    console.error("Failed to send alert email:", error);
    return NextResponse.json({ error: error.message || "Failed to send alert email" }, { status: 500 });
  }
}
