import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const PROJECT_SORT_FIELDS = ['updatedAt', 'createdAt', 'name', 'lastActivityAt'] as const;
export const PROJECT_COMPILERS = ['pdflatex', 'xelatex', 'lualatex'] as const;
export const PROJECT_TEMPLATES = ['blank', 'article', 'thesis', 'beamer'] as const;
export const PROJECT_ROLES = ['EDITOR', 'VIEWER'] as const;

const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export class ListProjectsDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiProperty({ required: false, enum: PROJECT_SORT_FIELDS })
  @IsOptional()
  @IsIn(PROJECT_SORT_FIELDS)
  sort?: (typeof PROJECT_SORT_FIELDS)[number];

  @ApiProperty({ required: false, enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  tag?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  favorite?: boolean;

  @ApiProperty({ required: false, enum: ['all', 'owned', 'shared'] })
  @IsOptional()
  @IsIn(['all', 'owned', 'shared'])
  scope?: 'all' | 'owned' | 'shared';

  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({ required: false, default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(48)
  limit?: number = 12;
}

export class CreateProjectDto {
  @ApiProperty({ example: 'Course project report' })
  @IsString()
  @Length(1, 80)
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ required: false, enum: PROJECT_TEMPLATES })
  @IsOptional()
  @IsIn(PROJECT_TEMPLATES)
  template?: (typeof PROJECT_TEMPLATES)[number];

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(24, { each: true })
  tags?: string[];

  @ApiProperty({ required: false, example: '#10b981' })
  @IsOptional()
  @Matches(COLOR_PATTERN, { message: 'color must be a hex value like #10b981' })
  color?: string;
}

export class UpdateProjectDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(24, { each: true })
  tags?: string[];

  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(COLOR_PATTERN, { message: 'color must be a hex value like #10b981' })
  color?: string;

  @ApiProperty({ required: false, enum: PROJECT_COMPILERS })
  @IsOptional()
  @IsIn(PROJECT_COMPILERS)
  compiler?: (typeof PROJECT_COMPILERS)[number];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  mainFilePath?: string;
}

export class AddMemberDto {
  @ApiProperty({ example: 'alice' })
  @IsString()
  @Length(3, 120)
  identifier: string;

  @ApiProperty({ required: false, enum: PROJECT_ROLES, default: 'EDITOR' })
  @IsOptional()
  @IsIn(PROJECT_ROLES)
  role?: (typeof PROJECT_ROLES)[number] = 'EDITOR';
}

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: PROJECT_ROLES })
  @IsIn(PROJECT_ROLES)
  role: (typeof PROJECT_ROLES)[number];
}

export class ShareLinkDto {
  @ApiProperty({ required: false, enum: PROJECT_ROLES, default: 'VIEWER' })
  @IsOptional()
  @IsIn(PROJECT_ROLES)
  role?: (typeof PROJECT_ROLES)[number] = 'VIEWER';
}

export class FavoriteDto {
  @ApiProperty()
  @IsBoolean()
  value: boolean;
}
