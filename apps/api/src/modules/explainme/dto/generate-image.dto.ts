import { IsString, IsOptional } from 'class-validator';

export class GenerateImageDto {
  @IsString()
  segmentId: string;

  @IsOptional()
  @IsString()
  prompt?: string;
}
