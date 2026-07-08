import { ArrayMinSize, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateDeploymentDto {
  @IsString()
  uploadedFileId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  deviceIds!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  installArgs?: string;
}
