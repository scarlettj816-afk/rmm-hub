import * as bcrypt from 'bcryptjs';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';

describe('AuthService', () => {
  const password = 'correct-horse-battery-staple';
  let passwordHash: string;
  let prisma: any;
  let jwt: any;
  let service: AuthService;

  beforeAll(async () => {
    passwordHash = await bcrypt.hash(password, 4); // low rounds, tests only
  });

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-1',
          email: 'tech@example.com',
          passwordHash,
          role: 'TECHNICIAN',
          organizationId: 'org-1',
        }),
      },
    };
    jwt = { signAsync: jest.fn().mockResolvedValue('signed.jwt.token') };
    service = new AuthService(prisma, jwt);
  });

  it('logs in successfully with the correct password', async () => {
    const result = await service.login('tech@example.com', password);
    expect(result.accessToken).toBe('signed.jwt.token');
    expect(result.user.email).toBe('tech@example.com');
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: 'user-1', role: 'TECHNICIAN', orgId: 'org-1' }),
    );
  });

  it('rejects an incorrect password', async () => {
    await expect(service.login('tech@example.com', 'wrong-password')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects an unknown email without revealing whether it exists', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login('nobody@example.com', password)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
