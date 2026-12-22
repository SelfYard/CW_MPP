import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class ExportToGithubDto {
  @ApiProperty()
  @IsUUID()
  projectId: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9._-]{1,100}$/, {
    message: 'repository name may contain only letters, digits, dots, dashes and underscores',
  })
  repository?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(350)
  description?: string;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  private?: boolean = true;
}
