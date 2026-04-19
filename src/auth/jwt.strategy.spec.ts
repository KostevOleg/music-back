import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  it('should be defined', () => {
    const configService = {
      getOrThrow: jest.fn().mockReturnValue('jwt-secret'),
    } as unknown as ConfigService;

    const strategy = new JwtStrategy(configService);

    expect(strategy).toBeDefined();
    expect(configService.getOrThrow).toHaveBeenCalledWith('JWT_SECRET');
  });

  it('should return payload from validate', () => {
    const configService = {
      getOrThrow: jest.fn().mockReturnValue('jwt-secret'),
    } as unknown as ConfigService;
    const strategy = new JwtStrategy(configService);
    const payload = {
      sub: 1,
      email: 'user@mail.com',
      role: 'USER',
    };

    expect(strategy.validate(payload)).toEqual(payload);
  });
});
