import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
      delete: jest.Mock;
    };
    refreshSession: {
      create: jest.Mock;
      findMany: jest.Mock;
      delete: jest.Mock;
    };
  };
  let jwtService: {
    signAsync: jest.Mock;
  };
  let configService: {
    getOrThrow: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
      },
      refreshSession: {
        create: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
      },
    };

    jwtService = {
      signAsync: jest.fn(),
    };

    configService = {
      getOrThrow: jest.fn((key: string) => {
        if (key === 'JWT_REFRESH_SECRET') {
          return 'refresh-secret';
        }

        if (key === 'JWT_REFRESH_EXPIRES_IN') {
          return '3600000';
        }

        throw new Error(`Unexpected config key: ${key}`);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
        {
          provide: JwtService,
          useValue: jwtService,
        },
        {
          provide: ConfigService,
          useValue: configService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should throw conflict exception if user already exists during register', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 1,
      email: 'test@mail.com',
    });

    await expect(
      service.register({
        email: 'test@mail.com',
        password: 'Password1',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should create user during register when email is free', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 2,
      email: 'new@mail.com',
      firstName: 'New',
      lastName: null,
      country: null,
      role: 'USER',
      createdAt: new Date('2026-04-19T10:00:00.000Z'),
      updatedAt: new Date('2026-04-19T10:00:00.000Z'),
    });

    const result = await service.register({
      email: 'new@mail.com',
      password: 'Password1',
      firstName: 'New',
    });

    expect(prisma.user.create).toHaveBeenCalled();
    expect(result.email).toBe('new@mail.com');
  });

  it('should throw unauthorized exception when login user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.login({
        email: 'missing@mail.com',
        password: 'Password1',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw unauthorized exception when password is invalid during login', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 1,
      email: 'test@mail.com',
      passwordHash: 'salt:hash',
      role: 'USER',
    });
    jest.spyOn(service as never, 'verifyValue').mockResolvedValue(false);

    await expect(
      service.login({
        email: 'test@mail.com',
        password: 'Password1',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should return access and refresh tokens during login', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 3,
      email: 'test@mail.com',
      passwordHash: 'salt:hash',
      role: 'USER',
    });
    jest.spyOn(service as never, 'verifyValue').mockResolvedValue(true);
    jest.spyOn(service as never, 'hashValue').mockResolvedValue('refresh-hash');
    jwtService.signAsync
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');
    prisma.refreshSession.create.mockResolvedValue({
      id: 1,
    });

    const result = await service.login({
      email: 'test@mail.com',
      password: 'Password1',
    });

    expect(jwtService.signAsync).toHaveBeenCalledTimes(2);
    expect(prisma.refreshSession.create).toHaveBeenCalled();
    expect(result).toEqual({
      access_token: 'access-token',
      refresh_token: 'refresh-token',
    });
  });

  it('should throw unauthorized exception when refresh user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.refresh(4, 'refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw unauthorized exception when refresh sessions do not exist', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 4,
      email: 'user@mail.com',
      role: 'USER',
    });
    prisma.refreshSession.findMany.mockResolvedValue([]);

    await expect(service.refresh(4, 'refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw unauthorized exception when refresh token does not match any session', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 4,
      email: 'user@mail.com',
      role: 'USER',
    });
    prisma.refreshSession.findMany.mockResolvedValue([
      {
        id: 10,
        refreshTokenHash: 'hash-1',
        expiresAt: new Date('2026-04-20T10:00:00.000Z'),
      },
    ]);
    jest.spyOn(service as never, 'verifyValue').mockResolvedValue(false);

    await expect(service.refresh(4, 'refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw unauthorized exception when refresh token is expired', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 4,
      email: 'user@mail.com',
      role: 'USER',
    });
    prisma.refreshSession.findMany.mockResolvedValue([
      {
        id: 10,
        refreshTokenHash: 'hash-1',
        expiresAt: new Date('2026-04-18T10:00:00.000Z'),
      },
    ]);
    jest.spyOn(service as never, 'verifyValue').mockResolvedValue(true);

    await expect(service.refresh(4, 'refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should return new access token during refresh', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 4,
      email: 'user@mail.com',
      role: 'USER',
    });
    prisma.refreshSession.findMany.mockResolvedValue([
      {
        id: 10,
        refreshTokenHash: 'hash-1',
        expiresAt: new Date('2026-04-20T10:00:00.000Z'),
      },
    ]);
    jest.spyOn(service as never, 'verifyValue').mockResolvedValue(true);
    jwtService.signAsync.mockResolvedValue('new-access-token');

    const result = await service.refresh(4, 'refresh-token');

    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 4,
      email: 'user@mail.com',
      role: 'USER',
    });
    expect(result).toEqual({
      access_token: 'new-access-token',
    });
  });

  it('should return current user from getMe', async () => {
    const user = {
      id: 5,
      email: 'me@mail.com',
      firstName: 'Me',
      lastName: 'User',
      country: 'GE',
      role: 'USER',
      createdAt: new Date('2026-04-19T10:00:00.000Z'),
      updatedAt: new Date('2026-04-19T10:00:00.000Z'),
    };

    prisma.user.findUnique.mockResolvedValue(user);

    const result = await service.getMe(5);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 5 },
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
    expect(result).toEqual(user);
  });

  it('should throw unauthorized exception when logout sessions do not exist', async () => {
    prisma.refreshSession.findMany.mockResolvedValue([]);

    await expect(service.logout(8, 'refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should throw unauthorized exception when logout token does not match any session', async () => {
    prisma.refreshSession.findMany.mockResolvedValue([
      {
        id: 11,
        refreshTokenHash: 'hash-1',
      },
    ]);
    jest.spyOn(service as never, 'verifyValue').mockResolvedValue(false);

    await expect(service.logout(8, 'refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should delete matched refresh session during logout', async () => {
    const deletedSession = {
      id: 11,
      userId: 8,
      createdAt: new Date('2026-04-19T10:00:00.000Z'),
      updatedAt: new Date('2026-04-19T10:00:00.000Z'),
      expiresAt: new Date('2026-04-20T10:00:00.000Z'),
    };

    prisma.refreshSession.findMany.mockResolvedValue([
      {
        id: 11,
        refreshTokenHash: 'hash-1',
      },
    ]);
    jest.spyOn(service as never, 'verifyValue').mockResolvedValue(true);
    prisma.refreshSession.delete.mockResolvedValue(deletedSession);

    const result = await service.logout(8, 'refresh-token');

    expect(prisma.refreshSession.delete).toHaveBeenCalledWith({
      where: {
        id: 11,
      },
      select: {
        userId: true,
        id: true,
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
      },
    });
    expect(result).toEqual(deletedSession);
  });

  it('should delete user by id', async () => {
    const deletedUser = {
      id: 9,
      email: 'delete@mail.com',
      firstName: 'Delete',
      lastName: 'Me',
      country: 'GE',
      role: 'USER',
      createdAt: new Date('2026-04-19T10:00:00.000Z'),
      updatedAt: new Date('2026-04-19T10:00:00.000Z'),
    };

    prisma.user.delete.mockResolvedValue(deletedUser);

    const result = await service.delete(9);

    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: 9 },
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
    expect(result).toEqual(deletedUser);
  });
});
