import { ConfigService } from '@nestjs/config';
import { JwtRefreshStrategy } from './jwt.refresh.strategy';

describe('JwtRefreshStrategy', () => {
  it('should be defined', () => {
    const configService = {
      getOrThrow: jest.fn().mockReturnValue('refresh-secret'),
    } as unknown as ConfigService;

    const strategy = new JwtRefreshStrategy(configService);

    expect(strategy).toBeDefined();
    expect(configService.getOrThrow).toHaveBeenCalledWith('JWT_REFRESH_SECRET');
  });

  it('should return payload with refresh token from authorization header', () => {
    const configService = {
      getOrThrow: jest.fn().mockReturnValue('refresh-secret'),
    } as unknown as ConfigService;
    const strategy = new JwtRefreshStrategy(configService);
    const req = {
      headers: {
        authorization: 'Bearer refresh-token',
      },
    };
    const payload = {
      sub: 2,
    };

    expect(strategy.validate(req as never, payload)).toEqual({
      sub: 2,
      refreshToken: 'refresh-token',
    });
  });
});
