import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CreateUserDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    register: jest.Mock;
    login: jest.Mock;
    refresh: jest.Mock;
    getMe: jest.Mock;
    delete: jest.Mock;
    logout: jest.Mock;
  };

  beforeEach(async () => {
    authService = {
      register: jest.fn(),
      login: jest.fn(),
      refresh: jest.fn(),
      getMe: jest.fn(),
      delete: jest.fn(),
      logout: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should pass register dto to auth service', () => {
    const dto: CreateUserDto = {
      email: 'test@mail.com',
      password: 'Password1',
      firstName: 'Test',
    };

    controller.register(dto);

    expect(authService.register).toHaveBeenCalledWith(dto);
  });

  it('should pass login dto to auth service', () => {
    const dto: LoginDto = {
      email: 'test@mail.com',
      password: 'Password1',
    };

    controller.login(dto);

    expect(authService.login).toHaveBeenCalledWith(dto);
  });

  it('should call refresh with user id and refresh token from request', () => {
    const req = {
      user: {
        sub: 7,
        refreshToken: 'refresh-token',
      },
    };

    controller.refresh(req);

    expect(authService.refresh).toHaveBeenCalledWith(7, 'refresh-token');
  });

  it('should call getMe with current user id', () => {
    const req = {
      user: {
        sub: 12,
        email: 'me@mail.com',
        role: 'USER',
      },
    };

    controller.returnMe(req as never);

    expect(authService.getMe).toHaveBeenCalledWith(12);
  });

  it('should call delete with current user id', () => {
    const req = {
      user: {
        sub: 15,
        email: 'me@mail.com',
        role: 'USER',
      },
    };

    controller.deleteMe(req as never);

    expect(authService.delete).toHaveBeenCalledWith(15);
  });

  it('should call logout with user id and refresh token', () => {
    const req = {
      user: {
        sub: 21,
        refreshToken: 'logout-token',
      },
    };

    controller.logout(req);

    expect(authService.logout).toHaveBeenCalledWith(21, 'logout-token');
  });
});
