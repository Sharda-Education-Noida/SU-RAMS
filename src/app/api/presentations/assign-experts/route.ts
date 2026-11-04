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

// GET: Returns list of scholars who have SRC presentations with external experts (for importing)
export async function GET(req: NextRequest) {
  const auth = await checkAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const type = req.nextUrl.searchParams.get("type") || "SRC";

    const presentations = await prisma.presentation.findMany({
      where: {
        type,
        OR: [
          { externalExperts: { not: null } },
          { researchNominees: { not: null } }
        ]
      },
      include: {
        scholar: {
          select: {
            id: true,
            scholarId: true,
            enrollmentNumber: true,
            firstName: true,
            lastName: true,
            department: {
              select: { departmentName: true }
            },
            school: {
              select: { schoolName: true }
            }
          }
        }
      },
      orderBy: {
        updatedAt: "desc"
      }
    });

    const catalog = presentations
      .map((p) => {
        let experts = [];
        let vcNominees = [];
        let deanNominees = [];
        try {
          const parsedExp = JSON.parse(p.externalExperts || "[]");
          if (Array.isArray(parsedExp)) experts = parsedExp;
        } catch {}
        try {
          const parsedNoms = JSON.parse(p.researchNominees || "[]");
          if (Array.isArray(parsedNoms)) {
            vcNominees = parsedNoms.filter((n: any) => n.nomineeType === "VC Nominee");
            deanNominees = parsedNoms.filter((n: any) => n.nomineeType !== "VC Nominee");
          }
        } catch {}

        return {
          presentationId: p.id,
          scholarId: p.scholar.id,
          scholarName: `${p.scholar.firstName} ${p.scholar.lastName}`,
          scholarCode: p.scholar.scholarId,
          enrollmentNumber: p.scholar.enrollmentNumber,
          departmentName: p.scholar.department?.departmentName || p.scholar.school?.schoolName || "",
          expertsCount: experts.length,
          experts,
          vcNomineesCount: vcNominees.length,
          vcNominees,
          deanNomineesCount: deanNominees.length,
          deanNominees
        };
      })
      .filter((cat) => cat.expertsCount > 0 || cat.vcNomineesCount > 0 || cat.deanNomineesCount > 0);

    // Collect all unique previously presented external experts and nominees across all presentations (most recent first)
    const allPresentations = await prisma.presentation.findMany({
      where: {
        OR: [
          { externalExperts: { not: null } },
          { researchNominees: { not: null } }
        ]
      },
      orderBy: {
        updatedAt: "desc"
      },
      select: {
        id: true,
        type: true,
        externalExperts: true,
        researchNominees: true,
        scholar: {
          select: {
            firstName: true,
            lastName: true
          }
        }
      }
    });

    const expertMap = new Map<string, any>();
    const vcNomineeMap = new Map<string, any>();
    const deanNomineeMap = new Map<string, any>();

    for (const p of allPresentations) {
      // Process External Experts
      try {
        if (p.externalExperts) {
          const parsed = JSON.parse(p.externalExperts || "[]");
          if (Array.isArray(parsed)) {
            for (const exp of parsed) {
              const name = (exp.name || "").trim();
              const email = (exp.email || "").trim();
              if (!name && !email) continue;

              const key = email ? email.toLowerCase() : name.toLowerCase();
              if (!expertMap.has(key)) {
                expertMap.set(key, {
                  name: exp.name || "",
                  email: exp.email || "",
                  mobile: exp.mobile || "",
                  designation: exp.designation || "",
                  specialization: exp.specialization || "",
                  affiliation: exp.affiliation || "",
                  presentedCount: 1,
                  lastType: p.type
                });
              } else {
                const existing = expertMap.get(key);
                existing.presentedCount += 1;
                if (!existing.mobile && exp.mobile) existing.mobile = exp.mobile;
                if (!existing.designation && exp.designation) existing.designation = exp.designation;
                if (!existing.specialization && exp.specialization) existing.specialization = exp.specialization;
                if (!existing.affiliation && exp.affiliation) existing.affiliation = exp.affiliation;
              }
            }
          }
        }
      } catch {}

      // Process VC & Dean Research Nominees
      try {
        if (p.researchNominees) {
          const parsed = JSON.parse(p.researchNominees || "[]");
          if (Array.isArray(parsed)) {
            for (const nom of parsed) {
              const name = (nom.name || "").trim();
              const email = (nom.email || "").trim();
              if (!name && !email) continue;

              const key = email ? email.toLowerCase() : name.toLowerCase();
              const isVc = nom.nomineeType === "VC Nominee";
              const targetMap = isVc ? vcNomineeMap : deanNomineeMap;

              if (!targetMap.has(key)) {
                targetMap.set(key, {
                  name: nom.name || "",
                  email: nom.email || "",
                  mobile: nom.mobile || "",
                  designation: nom.designation || "",
                  affiliation: nom.affiliation || "",
                  nomineeType: nom.nomineeType || (isVc ? "VC Nominee" : "Dean Research Nominee"),
                  presentedCount: 1,
                  lastType: p.type
                });
              } else {
                const existing = targetMap.get(key);
                existing.presentedCount += 1;
                if (!existing.mobile && nom.mobile) existing.mobile = nom.mobile;
                if (!existing.designation && nom.designation) existing.designation = nom.designation;
                if (!existing.affiliation && nom.affiliation) existing.affiliation = nom.affiliation;
              }
            }
          }
        }
      } catch {}
    }

    const presentedExperts = Array.from(expertMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    const presentedVcNominees = Array.from(vcNomineeMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    const presentedDeanNominees = Array.from(deanNomineeMap.values()).sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({ 
      catalog, 
      presentedExperts, 
      presentedVcNominees, 
      presentedDeanNominees 
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST: Assigns external experts to one or more selected scholars
export async function POST(req: NextRequest) {
  const auth = await checkAuth(req);
  const ALLOWED_ROLES = [
    "SUPER_ADMIN",
    "ADMIN",
    "RDC_ADMIN",
    "COORDINATOR",
    "VC",
    "DEAN",
    "DEAN_RESEARCH",
    "HOD",
    "SUPERVISOR"
  ];

  if (!auth || !ALLOWED_ROLES.includes(auth.role as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const {
      targetScholarIds,
      externalExperts,
      items,
      category = "expert",
      type: rawType,
      copyApprovalStatus = true
    } = body;

    const type = rawType || "DRC";

    if (!Array.isArray(targetScholarIds) || targetScholarIds.length === 0) {
      return NextResponse.json(
        { error: "At least one target scholar must be selected" },
        { status: 400 }
      );
    }

    const listToAssign = Array.isArray(items) && items.length > 0 
      ? items 
      : (Array.isArray(externalExperts) ? externalExperts : []);

    if (listToAssign.length === 0) {
      return NextResponse.json(
        { error: "List of experts or nominees is required" },
        { status: 400 }
      );
    }

    const presentationLabel = type === 'DRC'
      ? 'DRC Presentation (Research Plan Approval)'
      : type === 'SRC'
      ? 'SRC Presentation (Research Plan Approval)'
      : type === 'DRC_THESIS'
      ? 'DRC Presentation (Thesis Submission)'
      : 'SRC Presentation (Thesis Submission)';

    // Handle VC Nominees
    if (category === "vcNominee") {
      const cleanVcNominees = listToAssign.slice(0, 2).map((exp: any) => {
        const isApproved = copyApprovalStatus ? Boolean(exp.isApproved) : false;
        const priority = copyApprovalStatus && exp.priority ? String(exp.priority) : "";
        return {
          nomineeType: "VC Nominee",
          name: (exp.name || "").trim(),
          email: (exp.email || "").trim(),
          mobile: (exp.mobile || "").trim(),
          designation: (exp.designation || "").trim(),
          specialization: (exp.specialization || "").trim(),
          affiliation: (exp.affiliation || "").trim(),
          isApproved,
          priority
        };
      });

      let updatedCount = 0;
      let createdCount = 0;

      for (const scholarId of targetScholarIds) {
        const existing = await prisma.presentation.findFirst({
          where: { scholarId, type }
        });

        if (existing) {
          let existingNoms: any[] = [];
          try {
            existingNoms = JSON.parse(existing.researchNominees || "[]");
          } catch {
            existingNoms = [];
          }
          if (!Array.isArray(existingNoms)) existingNoms = [];
          const keptDeans = existingNoms.filter((n: any) => n.nomineeType !== "VC Nominee");
          const merged = [...cleanVcNominees, ...keptDeans];

          await prisma.presentation.update({
            where: { id: existing.id },
            data: {
              researchNominees: JSON.stringify(merged),
              updatedAt: new Date()
            }
          });
          updatedCount++;
        } else {
          await prisma.presentation.create({
            data: {
              scholarId,
              type,
              researchNominees: JSON.stringify(cleanVcNominees),
              verificationStatus: "PENDING",
              nomineesStatus: "PENDING"
            }
          });
          createdCount++;
        }

        try {
          await prisma.auditLog.create({
            data: {
              userId: auth.id as string,
              action: "ASSIGN_VC_NOMINEES",
              entity: "Presentation",
              entityId: scholarId,
              newValue: `Assigned ${cleanVcNominees.length} VC nominees (type: ${type})`
            }
          });
        } catch {}
      }

      return NextResponse.json({
        success: true,
        message: `Successfully assigned ${cleanVcNominees.length} VC nominees to ${presentationLabel} of ${targetScholarIds.length} scholar(s).`,
        assignedCount: targetScholarIds.length,
        updatedCount,
        createdCount,
        type,
        category: "vcNominee"
      });
    }

    // Handle Dean Research Nominees
    if (category === "deanNominee") {
      const cleanDeanNominees = listToAssign.slice(0, 2).map((exp: any) => {
        const isApproved = copyApprovalStatus ? Boolean(exp.isApproved) : false;
        const priority = copyApprovalStatus && exp.priority ? String(exp.priority) : "";
        return {
          nomineeType: "Dean Research Nominee",
          name: (exp.name || "").trim(),
          email: (exp.email || "").trim(),
          mobile: (exp.mobile || "").trim(),
          designation: (exp.designation || "").trim(),
          specialization: (exp.specialization || "").trim(),
          affiliation: (exp.affiliation || "").trim(),
          isApproved,
          priority
        };
      });

      let updatedCount = 0;
      let createdCount = 0;

      for (const scholarId of targetScholarIds) {
        const existing = await prisma.presentation.findFirst({
          where: { scholarId, type }
        });

        if (existing) {
          let existingNoms: any[] = [];
          try {
            existingNoms = JSON.parse(existing.researchNominees || "[]");
          } catch {
            existingNoms = [];
          }
          if (!Array.isArray(existingNoms)) existingNoms = [];
          const keptVcs = existingNoms.filter((n: any) => n.nomineeType === "VC Nominee");
          const merged = [...keptVcs, ...cleanDeanNominees];

          await prisma.presentation.update({
            where: { id: existing.id },
            data: {
              researchNominees: JSON.stringify(merged),
              updatedAt: new Date()
            }
          });
          updatedCount++;
        } else {
          await prisma.presentation.create({
            data: {
              scholarId,
              type,
              researchNominees: JSON.stringify(cleanDeanNominees),
              verificationStatus: "PENDING",
              nomineesStatus: "PENDING"
            }
          });
          createdCount++;
        }

        try {
          await prisma.auditLog.create({
            data: {
              userId: auth.id as string,
              action: "ASSIGN_DEAN_NOMINEES",
              entity: "Presentation",
              entityId: scholarId,
              newValue: `Assigned ${cleanDeanNominees.length} Dean Research nominees (type: ${type})`
            }
          });
        } catch {}
      }

      return NextResponse.json({
        success: true,
        message: `Successfully assigned ${cleanDeanNominees.length} Dean Research nominees to ${presentationLabel} of ${targetScholarIds.length} scholar(s).`,
        assignedCount: targetScholarIds.length,
        updatedCount,
        createdCount,
        type,
        category: "deanNominee"
      });
    }

    // Default: Handle External Experts
    const cleanExperts = listToAssign.map((exp: any, idx: number) => {
      const isApproved = copyApprovalStatus ? Boolean(exp.isApproved) : false;
      const priority = copyApprovalStatus && exp.priority ? String(exp.priority) : "";
      return {
        name: (exp.name || "").trim(),
        email: (exp.email || "").trim(),
        mobile: (exp.mobile || "").trim(),
        designation: (exp.designation || "").trim(),
        specialization: (exp.specialization || "").trim(),
        affiliation: (exp.affiliation || "").trim(),
        isApproved,
        priority
      };
    });

    const serializedExperts = JSON.stringify(cleanExperts);
    const anyApproved = cleanExperts.some((e) => e.isApproved);
    const targetStatus = anyApproved ? "APPROVED_BY_VC" : "PENDING";

    let updatedCount = 0;
    let createdCount = 0;

    for (const scholarId of targetScholarIds) {
      // Check if presentation exists for this scholar and presentation type
      const existing = await prisma.presentation.findFirst({
        where: {
          scholarId,
          type
        }
      });

      if (existing) {
        await prisma.presentation.update({
          where: { id: existing.id },
          data: {
            externalExperts: serializedExperts,
            vcExperts: serializedExperts,
            nomineesStatus: copyApprovalStatus && anyApproved ? "APPROVED_BY_VC" : existing.nomineesStatus,
            updatedAt: new Date()
          }
        });
        updatedCount++;
      } else {
        await prisma.presentation.create({
          data: {
            scholarId,
            type,
            externalExperts: serializedExperts,
            vcExperts: serializedExperts,
            nomineesStatus: targetStatus,
            verificationStatus: "PENDING"
          }
        });
        createdCount++;
      }

      // Record audit log
      try {
        await prisma.auditLog.create({
          data: {
            userId: auth.id as string,
            action: "ASSIGN_EXTERNAL_EXPERTS",
            entity: "Presentation",
            entityId: scholarId,
            newValue: `Assigned ${cleanExperts.length} external experts (type: ${type})`
          }
        });
      } catch {}
    }

    return NextResponse.json({
      success: true,
      message: `Successfully assigned ${cleanExperts.length} external experts to ${presentationLabel} of ${targetScholarIds.length} scholar(s).`,
      assignedCount: targetScholarIds.length,
      updatedCount,
      createdCount,
      type,
      category: "expert"
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
