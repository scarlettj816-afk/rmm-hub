import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';

export enum ShellTypeDto {
  CMD = 'CMD',
  POWERSHELL = 'POWERSHELL',
}

export class CreateCommandDto {
  @IsEnum(ShellTypeDto)
  shell!: ShellTypeDto;

  @IsString()
  @MinLength(1)
  @MaxLength(20_000)
  script!: string;
}
