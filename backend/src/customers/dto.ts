import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCustomerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;
}

export class CreateAgentTokenDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string;
}
