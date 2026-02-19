import { IsString, IsNumber, IsOptional, Min, Max } from 'class-validator';

export class GenerateDirectorDto {
  @IsString()
  subject: string;

  @IsNumber()
  @Min(1)
  @Max(12)
  grade: number;

  @IsString()
  lessonTitle: string;

  @IsString()
  conceptTitle: string;

  @IsString()
  language: string;

  @IsNumber()
  @Min(10)
  @Max(300)
  targetDurationSec: number;

  @IsString()
  conceptText: string;

  @IsOptional()
  @IsString()
  createdBy?: string;
}
