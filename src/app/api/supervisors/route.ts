import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { jwtVerify } from 'jose';
import { stripSensitiveUserData, validateId } from '@/lib/validation';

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

export async function GET(req: NextRequest) {
  const auth = await checkAuth(req);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rawDeptId = req.nextUrl.searchParams.get('departmentId');
  let departmentId: string | undefined = undefined;

  if (rawDeptId) {
    const deptVal = validateId(rawDeptId, 'Department ID');
    if (!deptVal.isValid) {
      return NextResponse.json({ error: deptVal.error }, { status: 400 });
    }
    departmentId = deptVal.value;
  }

  const [supervisors, coSupervisors, rdcMembers] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: { name: 'SUPERVISOR' },
        ...(departmentId ? { departmentId } : {})
      },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.user.findMany({
      where: {
        role: { name: 'CO_SUPERVISOR' },
        ...(departmentId ? { departmentId } : {})
      },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.user.findMany({
      where: {
        role: { name: { in: ['RDC_MEMBER', 'DRC_MEMBER'] } }
      },
      orderBy: { createdAt: 'desc' }
    })
  ]);

  return NextResponse.json({
    supervisors: stripSensitiveUserData(supervisors),
    coSupervisors: stripSensitiveUserData(coSupervisors),
    rdcMembers: stripSensitiveUserData(rdcMembers),
    drcMembers: stripSensitiveUserData(rdcMembers)
  });
}
