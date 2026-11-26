import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';
import prisma from '@/lib/prisma';

const secretKey = process.env.JWT_SECRET || 'super-secret-fallback-key-change-in-production';
const key = new TextEncoder().encode(secretKey);

export async function GET(request: NextRequest) {
  const token = request.cookies.get('auth-token')?.value;

  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { payload } = await jwtVerify(token, key);
    
    const user = await prisma.user.findUnique({
      where: { id: payload.id as string },
      include: { role: true }
    });

    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    if (user.role.name === 'STUDENT' || user.role.name === 'SCHOLAR') {
      const scholar = await prisma.scholar.findUnique({
        where: { email: user.email },
        select: { id: true, status: true }
      });
      if (scholar) {
        if (scholar.status === 'WITHDRAW') {
          return NextResponse.json({ error: 'Account withdrawn' }, { status: 403 });
        }
        const awardDoc = await prisma.scholarDocument.findFirst({
          where: { scholarId: scholar.id, documentType: 'AWARD_THESIS_CONFIG' },
          orderBy: { updatedAt: 'desc' }
        });
        if (awardDoc?.remarks) {
          try {
            const awardData = JSON.parse(awardDoc.remarks);
            const phdStatus = awardData?.phdStatus || awardData?.progressStatus;
            if (phdStatus === 'WITHDRAW') {
              return NextResponse.json({ error: 'Account withdrawn' }, { status: 403 });
            }
          } catch {}
        }
      }
    }

    const roleMap: Record<string, string> = {
      'SUPER_ADMIN': 'Administrator',
      'VC': 'Vice Chancellor',
      'RDC_ADMIN': 'RDC Admin',
      'RDC_MEMBER': 'DRC Member',
      'DRC_MEMBER': 'DRC Member',
      'SUPERVISOR': 'Supervisor',
      'CO_SUPERVISOR': 'Co-Supervisor',
      'DEAN': 'Dean',
      'DEAN_RESEARCH': 'Dean Research',
      'HOD': 'Head of Department',
      'COORDINATOR': 'Coordinator',
      'SCHOLAR': 'Ph.D. Scholar'
    };

    return NextResponse.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: roleMap[user.role.name] || user.role.name,
      rawRole: user.role.name,
      schoolId: user.schoolId,
      departmentId: user.departmentId,
      initials: user.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()
    });
  } catch (error) {
    return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
  }
}