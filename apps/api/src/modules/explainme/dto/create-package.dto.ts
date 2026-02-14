import { IsString, IsNumber, IsOptional } from 'class-validator';

export class CreatePackageDto {
  @IsString()
  tenantId: string;

  @IsString()
  subjectId: string;

  @IsNumber()
  grade: number;

  @IsString()
  lessonId: string;

  @IsString()
  conceptId: string;

  @IsString()
  language: string;

  @IsOptional()
  @IsString()
  createdBy?: string;
}
