import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { sendThesisExpiryAlertEmail } from "@/lib/mailer";

export async function GET(req: NextRequest) {
  try {
    const awardDocs = await prisma.scholarDocument.findMany({
      where: {
        documentType: "AWARD",
      },
      include: {
        scholar: {
          select: {
            id: true,
            scholarId: true,
            firstName: true,
            lastName: true,
            email: true,
            enrollmentNumber: true,
            status: true
          }
        }
      }
    });

    let alertedCount = 0;
    const checkedCount = awardDocs.length;

    for (const doc of awardDocs) {
      if (!doc.remarks || !doc.scholar || !doc.scholar.email) continue;

      let awardData: any = {};
      try {
        awardData = JSON.parse(doc.remarks);
      } catch {
        continue;
      }

      const thesisDateVal = awardData.thesisDate;
      if (!thesisDateVal) continue;

      const currentPhdStatus = awardData.phdStatus || (doc.scholar.status === "AWARDED" ? "AWARDED" : "");
      const isThesisSubmitted = currentPhdStatus === "THESIS_SUBMITTED" || currentPhdStatus === "AWARDED";

      // If thesis is already submitted or already alerted, skip
      if (isThesisSubmitted || awardData.thesisAlertEmailSentAt) continue;

      const assignedTime = new Date(thesisDateVal).getTime();
      const diffTime = Date.now() - assignedTime;
      const daysCompleted = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
      const daysRemaining = Math.max(0, 60 - daysCompleted);

      // Trigger if 50 or more days completed and NOT thesis submitted
      if (daysCompleted >= 50) {
        const emailResult = await sendThesisExpiryAlertEmail({
          to: doc.scholar.email,
          scholarName: `${doc.scholar.firstName} ${doc.scholar.lastName}`,
          scholarId: doc.scholar.scholarId,
          enrollmentNo: doc.scholar.enrollmentNumber,
          thesisDate: thesisDateVal,
          daysCompleted,
          daysRemaining
        });

        if (emailResult.success) {
          awardData.thesisAlertEmailSentAt = new Date().toISOString();
          awardData.thesisAlertEmailRecipient = doc.scholar.email;
          await prisma.scholarDocument.update({
            where: { id: doc.id },
            data: { remarks: JSON.stringify(awardData) }
          });
          alertedCount++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `Checked ${checkedCount} scholars. Dispatched 50-day warning alerts to ${alertedCount} scholars.`,
      checkedCount,
      alertedCount
    });
  } catch (error: any) {
    console.error("Cron check-thesis-alerts failed:", error);
    return NextResponse.json({ error: error.message || "Failed to run alert check" }, { status: 500 });
  }
}
