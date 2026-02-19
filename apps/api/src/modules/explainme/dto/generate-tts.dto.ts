import { IsString, IsOptional } from 'class-validator';

export class GenerateTtsDto {
  @IsString()
  segmentId: string;

  @IsOptional()
  @IsString()
  voice?: string;
}
