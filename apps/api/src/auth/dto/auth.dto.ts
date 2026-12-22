import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;

export class RegisterDto {
  @ApiProperty({ example: 'author@example.com' })
  @IsEmail({}, { message: 'email must be a valid address' })
  @MaxLength(120)
  email: string;

  @ApiProperty({ example: 'author' })
  @Matches(USERNAME_PATTERN, {
    message: 'username must be 3-24 characters long and contain only letters, digits and underscores',
  })
  username: string;

  @ApiProperty({ example: 'Denis', required: false })
  @IsOptional()
  @IsString()
  @Length(1, 60)
  name?: string;

  @ApiProperty({ example: 'Secret123' })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(PASSWORD_PATTERN, { message: 'password must contain at least one letter and one digit' })
  password: string;
}

export class LoginDto {
  @ApiProperty({ example: 'author@example.com', description: 'Email address or username' })
  @IsString()
  @MaxLength(120)
  login: string;

  @ApiProperty({ example: 'Secret123' })
  @IsString()
  @MaxLength(72)
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  refreshToken: string;
}

export class TokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  token: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  token: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(PASSWORD_PATTERN, { message: 'password must contain at least one letter and one digit' })
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(72)
  currentPassword: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(PASSWORD_PATTERN, { message: 'password must contain at least one letter and one digit' })
  newPassword: string;
}
