import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength, Min } from 'class-validator';

export class CreateFileDto {
  @ApiProperty({ example: 'chapter.tex' })
  @IsString()
  @Length(1, 64)
  name: string;

  @ApiProperty({ enum: ['FILE', 'FOLDER'] })
  @IsIn(['FILE', 'FOLDER'])
  type: 'FILE' | 'FOLDER';

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2_000_000)
  content?: string;
}

export class UpdateFileDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(1, 64)
  name?: string;

  @ApiProperty({ required: false, nullable: true, description: 'Target folder id, null moves to the root' })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2_000_000)
  content?: string;
}

export class CreateVersionDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;
}

export class ListFilesDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  depth?: number;
}
