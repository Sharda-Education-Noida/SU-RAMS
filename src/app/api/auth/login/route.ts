import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { signToken } from '@/lib/jwt';
import { createRateLimiter } from '@/lib/rateLimit';
import { validateEmail, validateText } from '@/lib/validation';

const loginLimiter = createRateLimiter({ intervalMs: 60 * 1000 });

export async function POST(request: Request) {
  try {
    // Rate Limiting: 10 login attempts per minute per IP
    const forwarded = request.headers.get('x-forwarded-for');
    const ip = (forwarded ? forwarded.split(',')[0].trim() : null) || '127.0.0.1';
    const rateCheck = loginLimiter.check(ip, 10);
    if (!rateCheck.success) {
      return loginLimiter.rejectResponse(rateCheck, 'Too many login attempts. Please wait before trying again.');
    }

    const body = await request.json();
    const { email, password } = body;

    // Strict Input Type & Format Validation
    const emailValidation = validateEmail(email, 'Email');
    if (!emailValidation.isValid) {
      return NextResponse.json({ error: emailValidation.error }, { status: 400 });
    }

    const passwordValidation = validateText(password, { fieldName: 'Password', minLength: 1, maxLength: 128 });
    if (!passwordValidation.isValid) {
      return NextResponse.json({ error: passwordValidation.error }, { status: 400 });
    }

    const safeEmail = emailValidation.value!;
    const safePassword = passwordValidation.value!;

    const user = await prisma.user.findUnique({
      where: { email: safeEmail },
      include: { role: true },
    });

    if (!user) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    if (user.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'Account is disabled' }, { status: 403 });
    }

    if (user.role.name === 'STUDENT' || user.role.name === 'SCHOLAR') {
      const scholar = await prisma.scholar.findUnique({
        where: { email: user.email },
        select: { id: true, status: true }
      });
      if (scholar) {
        if (scholar.status === 'WITHDRAW') {
          return NextResponse.json(
            { error: 'Login blocked: Your Ph.D. status is Withdraw.' },
            { status: 403 }
          );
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
              return NextResponse.json(
                { error: 'Login blocked: Your Ph.D. status is Withdraw.' },
                { status: 403 }
              );
            }
          } catch {}
        }
      }
    }

    const isPasswordValid = await bcrypt.compare(safePassword, user.passwordHash);

    if (!isPasswordValid) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    // Create payload
    const payload = {
      id: user.id,
      email: user.email,
      role: user.role.name,
      schoolId: user.schoolId,
      departmentId: user.departmentId,
    };

    // Sign token
    const token = await signToken(payload);

    // Set HTTP-only cookie
    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role.name,
      },
    });

    response.cookies.set({
      name: 'auth-token',
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 hours
    });

    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
