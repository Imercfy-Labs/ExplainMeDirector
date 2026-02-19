import { IsString, IsNumber, Min } from 'class-validator';

export class RegenerateSegmentDto {
  @IsString()
  segmentId: string;

  @IsString()
  instruction: string;
}
