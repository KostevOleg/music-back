import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { StringValue } from 'ms';

const scrypt = promisify(scryptCallback);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private async hashValue(value: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derivedKey = (await scrypt(value, salt, 64)) as Buffer;

    return `${salt}:${derivedKey.toString('hex')}`;
  }
  
  private async verifyValue(value: string, hash: string): Promise<boolean> {
    const [salt, storedHash] = hash.split(':');

    if (!salt   || !storedHash) {
      return false;
    }

    const derivedKey = (await scrypt(value, salt, 64)) as Buffer;

    return timingSafeEqual(
      Buffer.from(derivedKey.toString('hex'), 'hex'),
      Buffer.from(storedHash, 'hex'),
    );
  }

  async register(dto: CreateUserDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: {
        email: dto.email,
      },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const passwordHash = await this.hashValue(dto.password)

    return this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        country: dto.country,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        country: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: {
        email: dto.email,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid data');
    }
    const isPasswordValid = await this.verifyValue(dto.password, user.passwordHash)

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid data');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const refreshPayload = {
      sub: user.id,
    };

    const accessToken = await this.jwt.signAsync(payload);
    const refreshToken = await this.jwt.signAsync(refreshPayload, {
      secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: this.config.getOrThrow<string>('JWT_REFRESH_EXPIRES_IN') as StringValue,
    });

    const refreshHash = await this.hashValue(refreshToken)
    const expiresAt = new Date(
      Date.now() + Number(this.config.getOrThrow<number>('JWT_REFRESH_EXPIRES_IN'))
    );

    await this.prisma.refreshSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: refreshHash,
        expiresAt,
      },
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  async refresh(userId: number, refreshToken: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const sessions = await this.prisma.refreshSession.findMany({
      where: {
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!sessions.length) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    let matchedSession : {id :number, expiresAt : Date} | null = null
    for(const session of sessions){
      const isValid = await this.verifyValue(refreshToken, session.refreshTokenHash)
      if (isValid) {
        matchedSession = session
        break
      }
    }
    if(!matchedSession){
      throw new UnauthorizedException('Invalid refresh token')
    }
    if (matchedSession.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
    const accessToken = await this.jwt.signAsync(payload);

    return {
      access_token: accessToken,
    };
  }

   async getMe(userId: number) {
    return this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        country: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async logout(userId: number, refreshToken: string) {
      const sessions = await this.prisma.refreshSession.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      if (!sessions.length) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      let matchedSession: { id: number } | null = null;

      for (const session of sessions) {
        const isValid = await this.verifyValue(refreshToken, session.refreshTokenHash);

        if (isValid) {
          matchedSession = session;
          break;
        }
      }

      if (!matchedSession) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      return this.prisma.refreshSession.delete({
        where: {
          id: matchedSession.id,
        },
        select: {
          userId: true,
          id: true,
          createdAt: true,
          updatedAt: true,
           expiresAt :true
        }
      });
  }

  async delete(userId: number) {
    return this.prisma.user.delete({
      where: {
        id: userId,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        country: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
}
