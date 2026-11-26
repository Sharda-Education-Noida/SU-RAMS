import { NextRequest, NextResponse } from "next/server";
import prisma from '@/lib/prisma';
import { jwtVerify } from 'jose';

const secretKey = process.env.JWT_SECRET || 'super-secret-fallback-key-change-in-production';
const key = new TextEncoder().encode(secretKey);

async function checkAuth(req: NextRequest) {
  const token = req.cookies.get('auth-token')?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    return payload;
  } catch (error) {
    return null;
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
        return NextResponse.json({ error: "Forbidden: You cannot access other scholars' presentations." }, { status: 403 });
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

    const type = req.nextUrl.searchParams.get("type");
    const whereClause = type && type !== "ALL" ? { scholarId: id, type } : { scholarId: id };
    const presentations = await prisma.presentation.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" }
    });
    return NextResponse.json({ presentations });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await checkAuth(req);
  const ALLOWED_ROLES = ["SUPER_ADMIN", "ADMIN", "RDC_ADMIN", "COORDINATOR", "HOD", "DEAN", "VC", "SUPERVISOR"];
  if (!auth || !ALLOWED_ROLES.includes(auth.role as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await params;
    const data = await req.json();

    const presentation = await prisma.presentation.create({
      data: {
        scholarId: id,
        type: data.type || 'DRC',
        researchNominees: data.researchNominees,
        nomineesStatus: data.nomineesStatus || 'APPROVED_BY_VC',
        synopsisUrl: data.synopsisUrl,
        momUrl: data.momUrl || data.thesisUrl,
        documentsUrl: data.documentsUrl,
        thesisUrl: data.thesisUrl || (data.type === 'SRC_THESIS' ? data.momUrl : undefined),
        researchArticles: data.researchArticles,
        conferencePresentations: data.conferencePresentations,
        externalExperts: data.externalExperts,
        vcExperts: data.vcExperts,
        presentationDate: data.presentationDate,
        presentationTime: data.presentationTime,
        researchTitle: data.researchTitle || null,
        result: data.result,
        remarks: data.remarks
      }
    });

    return NextResponse.json({ message: "Presentation recorded successfully", presentation });
  } catch (error: any) {
    console.error("Error in POST presentation:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
