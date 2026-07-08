import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CustomersService } from './customers.service';
import { CreateCustomerDto, CreateAgentTokenDto } from './dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  list(@Req() req: any) {
    return this.customersService.list(req.user.orgId);
  }

  @Roles('ADMIN')
  @Post()
  create(@Req() req: any, @Body() dto: CreateCustomerDto) {
    return this.customersService.create(req.user.orgId, dto, req.user.sub);
  }

  @Get(':id/tokens')
  listTokens(@Req() req: any, @Param('id') id: string) {
    return this.customersService.listTokens(req.user.orgId, id);
  }

  @Roles('ADMIN')
  @Post(':id/tokens')
  createToken(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: CreateAgentTokenDto,
  ) {
    return this.customersService.createToken(
      req.user.orgId,
      id,
      dto,
      req.user.sub,
    );
  }

  @Roles('ADMIN')
  @Post(':id/tokens/:tokenId/revoke')
  revokeToken(
    @Req() req: any,
    @Param('id') id: string,
    @Param('tokenId') tokenId: string,
  ) {
    return this.customersService.revokeToken(
      req.user.orgId,
      id,
      tokenId,
      req.user.sub,
    );
  }
}
