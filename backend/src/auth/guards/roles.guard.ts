import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, AppRole } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AppRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required || required.length === 0) return true; // no restriction

    const req = context.switchToHttp().getRequest();
    const role: AppRole | undefined = req.user?.role;

    if (!role || !required.includes(role)) {
      throw new ForbiddenException(
        `This action requires one of these roles: ${required.join(', ')}`,
      );
    }
    return true;
  }
}
