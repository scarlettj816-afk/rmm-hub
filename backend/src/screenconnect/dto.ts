import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class UpdateScreenConnectSettingsDto {
  @IsUrl({ require_tld: false }, { message: 'baseUrl must be a valid URL' })
  @MaxLength(500)
  baseUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  apiKey?: string;
}
