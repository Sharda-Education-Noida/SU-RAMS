import { NextRequest, NextResponse } from "next/server";
import prisma from '@/lib/prisma';
import { verifyToken } from "@/lib/jwt";


async function checkAuth(req: NextRequest) {
  const token = req.cookies.get('auth-token')?.value;
  if (!token) return null;
  return await verifyToken(token);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const payload = await checkAuth(req);
    if (!payload || !payload.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const user = await prisma.user.findUnique({
      where: { id: payload.id as string },
      include: { role: true }
    });

    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { stage = "RDC", status = "VERIFIED", remarks } = await req.json();

    const allowedRdcRoles = ["RDC_ADMIN", "SUPER_ADMIN", "VC", "ADMIN"];
    if (stage === "RDC" || stage === "RDC_ADMIN") {
      if (!allowedRdcRoles.includes(user.role.name)) {
        return NextResponse.json({ error: "Only RDC Admin can perform this verification" }, { status: 403 });
      }
    } else if (stage === "HOD" || stage === "DEAN") {
      if (user.role.name !== stage && !allowedRdcRoles.includes(user.role.name)) {
        return NextResponse.json({ error: `Only ${stage} or RDC Admin can perform this verification` }, { status: 403 });
      }
    } else {
      return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    }

    const verificationStage = (stage === "RDC_ADMIN" || stage === "RDC") ? "RDC" : stage;
    const { id: scholarId } = await params;

    const scholar = await prisma.scholar.findUnique({
      where: { id: scholarId },
    });

    if (!scholar) return NextResponse.json({ error: "Scholar not found" }, { status: 404 });
    
    // Check school/dept match if HOD/DEAN
    if (verificationStage === "HOD" && scholar.departmentId !== user.departmentId && !allowedRdcRoles.includes(user.role.name)) {
      return NextResponse.json({ error: "Cannot verify scholar from another department" }, { status: 403 });
    }
    if (verificationStage === "DEAN" && scholar.schoolId !== user.schoolId && !allowedRdcRoles.includes(user.role.name)) {
      return NextResponse.json({ error: "Cannot verify scholar from another school" }, { status: 403 });
    }

    // Find existing
    const existing = await prisma.scholarVerification.findFirst({
      where: { scholarId, stage: verificationStage }
    });

    let verification;
    if (existing) {
      verification = await prisma.scholarVerification.update({
        where: { id: existing.id },
        data: {
          status,
          remarks,
          verifiedById: user.id,
          verifiedAt: new Date(),
        }
      });
    } else {
      verification = await prisma.scholarVerification.create({
        data: {
          scholarId,
          stage: verificationStage,
          status,
          remarks,
          verifiedById: user.id,
          verifiedAt: new Date(),
        }
      });
    }

    if (verificationStage === "RDC" && status === "VERIFIED") {
      await prisma.scholar.update({
        where: { id: scholarId },
        data: {
          verificationStatus: "COMPLETE",
          matriculationStatus: "APPROVED",
          approvedBy: user.name,
          approvedAt: new Date(),
        }
      });
    }

    return NextResponse.json({ success: true, verification });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
